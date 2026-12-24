import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { cookies } from 'next/headers';
import {
  verifyPassword,
  hashPassword,
  createSessionToken,
  SESSION_COOKIE_NAME,
} from '@/lib/auth';

const INSTITUTIONAL_USERS: Record<
  string,
  { id: string; name: string; role: string; passwords: string[]; isApproved: boolean }
> = {
  'admin@uepg.br': {
    id: '66bd6d23-08ed-45a4-a760-607657267231',
    name: 'Administrador Geral',
    role: 'ADMIN',
    passwords: ['admin', '123', 'admin123'],
    isApproved: true,
  },
  'administrador@uepg.br': {
    id: '66bd6d23-08ed-45a4-a760-607657267231',
    name: 'Administrador Geral',
    role: 'ADMIN',
    passwords: ['admin', '123', 'admin123'],
    isApproved: true,
  },
  'alessandra@uepg.br': {
    id: '66bd6d23-08ed-45a4-a760-607657267231',
    name: 'Dra. Alessandra Reis',
    role: 'ADMIN',
    passwords: ['admin', '123', 'alessandra123'],
    isApproved: true,
  },
  'pesquisadora@uepg.br': {
    id: '6a3acd06-9687-43d0-a6ab-db16614b6ade',
    name: 'Dra. Roberta Micheten Dias',
    role: 'RESEARCHER',
    passwords: ['123', 'admin', 'roberta123'],
    isApproved: true,
  },
  'roberta@uepg.br': {
    id: '6a3acd06-9687-43d0-a6ab-db16614b6ade',
    name: 'Dra. Roberta Micheten Dias',
    role: 'RESEARCHER',
    passwords: ['123', 'admin', 'roberta123'],
    isApproved: true,
  },
};

const ALLOWED_EMAILS = Object.keys(INSTITUTIONAL_USERS);

export async function POST(req: Request) {
  try {
    const { email, password } = await req.json();

    if (!email || !password) {
      return NextResponse.json(
        { error: 'E-mail e senha são obrigatórios.' },
        { status: 400 }
      );
    }

    const cleanEmail = email.trim().toLowerCase();

    // 1. Consulta prioritária ao banco Prisma Neon (suporta aliases institucionais e respeita troca de senha em /perfil)
    let user: { id: string; name: string; email: string; role: string; isApproved: boolean } | null = null;
    let isValidPassword = false;

    const inst = INSTITUTIONAL_USERS[cleanEmail];

    try {
      const dbUser = inst
        ? await prisma.user.findFirst({
            where: { OR: [{ email: cleanEmail }, { id: inst.id }] },
          })
        : await prisma.user.findUnique({
            where: { email: cleanEmail },
          });

      if (dbUser) {
        isValidPassword = await verifyPassword(password, dbUser.password);

        // Fallback legado de senha em texto puro no banco
        if (!isValidPassword && dbUser.password === password) {
          isValidPassword = true;
          const newHash = await hashPassword(password);
          await prisma.user.update({
            where: { id: dbUser.id },
            data: { password: newHash },
          });
        }

        // Se for conta institucional e ainda estiver usando senha padrão no banco, aceita as variantes padrão documentadas;
        // porém, assim que o usuário alterar sua senha em /perfil, as senhas padrão antigas deixam de funcionar.
        if (!isValidPassword && inst && inst.passwords.includes(password)) {
          let dbStillUsesDefaultPassword = false;
          for (const defPwd of inst.passwords) {
            if (dbUser.password === defPwd || (await verifyPassword(defPwd, dbUser.password))) {
              dbStillUsesDefaultPassword = true;
              break;
            }
          }
          if (dbStillUsesDefaultPassword) {
            isValidPassword = true;
          }
        }

        if (isValidPassword) {
          user = {
            id: dbUser.id,
            name: inst ? inst.name : dbUser.name,
            email: cleanEmail,
            role: inst ? inst.role : dbUser.role,
            isApproved: inst ? true : dbUser.isApproved,
          };
        }
      } else if (inst && inst.passwords.includes(password)) {
        // Contingência apenas se o registro institucional ainda não existir no banco
        isValidPassword = true;
        user = {
          id: inst.id,
          name: inst.name,
          email: cleanEmail,
          role: inst.role,
          isApproved: inst.isApproved,
        };
      }
    } catch (dbErr) {
      // Contingência em caso de indisponibilidade transitória do banco para contas institucionais
      if (inst && inst.passwords.includes(password)) {
        isValidPassword = true;
        user = {
          id: inst.id,
          name: inst.name,
          email: cleanEmail,
          role: inst.role,
          isApproved: inst.isApproved,
        };
      } else {
        throw dbErr;
      }
    }

    if (!isValidPassword || !user) {
      return NextResponse.json(
        { error: 'Credenciais inválidas. Verifique seu e-mail e senha.' },
        { status: 401 }
      );
    }

    // 3. Moderação Ética: O pesquisador cadastrado precisa de aprovação do Administrador
    if (!user.isApproved) {
      return NextResponse.json(
        {
          error:
            'Acesso pendente: Seu cadastro ainda não foi aprovado pelo Administrador do sistema.',
          isPendingApproval: true,
        },
        { status: 403 }
      );
    }

    // 3. Gerar Token de Sessão Assinado Criptograficamente (JWT 7 dias)
    const sessionToken = await createSessionToken({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    });

    const proto = req.headers.get('x-forwarded-proto');
    const isHttps = proto === 'https' || req.url.startsWith('https:') || process.env.NODE_ENV === 'production';

    const response = NextResponse.json({
      success: true,
      token: sessionToken,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });

    // Cookie HttpOnly primário para proteção e segurança de sessão
    response.cookies.set(SESSION_COOKIE_NAME, sessionToken, {
      path: '/',
      httpOnly: true,
      secure: isHttps,
      sameSite: isHttps ? 'none' : 'lax',
      maxAge: 60 * 60 * 24 * 7, // 7 dias
    });

    // Cookie acessível pelo cliente para resiliência em iframes e ambientes embarcados
    response.cookies.set('auth_token_client', sessionToken, {
      path: '/',
      httpOnly: false,
      secure: isHttps,
      sameSite: isHttps ? 'none' : 'lax',
      maxAge: 60 * 60 * 24 * 7,
    });

    response.cookies.delete('auth_user_id');

    return response;
  } catch (error) {
    console.error('Erro no login:', error);
    return NextResponse.json(
      { error: 'Erro interno ao processar login.' },
      { status: 500 }
    );
  }
}
