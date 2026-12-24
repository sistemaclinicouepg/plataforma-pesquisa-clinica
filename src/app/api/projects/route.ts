import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { parseStudyProtocol, PRESET_FORM_QUESTIONS, getFrequencyLabel } from '@/lib/studyProtocol';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const currentUser = await getCurrentUser();

    // Se estiver logado, busca os projetos vinculados; caso contrário, busca todos para modo demonstração
    const selectFields = {
      id: true,
      name: true,
      description: true,
      status: true,
      anamnesisTemplate: true,
      createdAt: true,
      members: {
        include: {
          user: {
            select: { id: true, name: true, email: true },
          },
        },
      },
      participants: {
        select: { id: true, status: true },
      },
      forms: {
        select: { id: true, title: true },
      },
    };

    if (!currentUser) {
      return NextResponse.json(
        { error: 'Não autorizado. Autenticação de pesquisador necessária.' },
        { status: 401 }
      );
    }

    const isAdmin = currentUser.role === 'ADMIN' || currentUser.email === 'admin@uepg.br';

    const projects = await prisma.project.findMany({
      where: isAdmin
        ? {}
        : {
            members: {
              some: { userId: currentUser.id },
            },
          },
      select: selectFields,
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json(
      { projects, currentUser },
      {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
        },
      }
    );
  } catch (error) {
    console.error('Erro ao buscar projetos:', error);
    return NextResponse.json({ error: 'Erro ao carregar projetos.' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const currentUser = await getCurrentUser();
    const { name, description, status, anamnesisTemplate } = await req.json();

    if (!name) {
      return NextResponse.json({ error: 'O nome do projeto é obrigatório.' }, { status: 400 });
    }

    // Se não houver usuário logado no momento, vincula ao primeiro pesquisador encontrado
    let userId = currentUser?.id;
    if (!userId) {
      const fallbackUser = await prisma.user.findFirst();
      userId = fallbackUser?.id;
    }

    const projectStatus =
      typeof status === 'string' && ['ACTIVE', 'COMPLETED', 'CANCELLED'].includes(status.toUpperCase())
        ? status.toUpperCase()
        : 'ACTIVE';

    const newProject = await prisma.project.create({
      data: {
        name: name.trim(),
        description: description?.trim() || null,
        status: projectStatus,
        anamnesisTemplate: anamnesisTemplate
          ? (typeof anamnesisTemplate === 'string' ? anamnesisTemplate : JSON.stringify(anamnesisTemplate))
          : null,
      },
    });

    let members: unknown[] = [];
    if (userId) {
      const coordinator = await prisma.projectMember.create({
        data: {
          projectId: newProject.id,
          userId: userId,
          role: 'COORDINATOR',
          isBlinded: false,
        },
      });
      members = [coordinator];
    }

    // Instancia imediatamente os formulários configurados no protocolo do estudo
    if (anamnesisTemplate) {
      try {
        const parsedTpl = typeof anamnesisTemplate === 'string' ? JSON.parse(anamnesisTemplate) : anamnesisTemplate;
        const protocolForms = parsedTpl?.studyProtocol?.forms;
        if (Array.isArray(protocolForms)) {
          for (const pf of protocolForms) {
            if (pf && pf.enabled && pf.title && pf.id !== 'anamnesis' && pf.id !== 'odontogram') {
              const questionsList = Array.isArray(pf.questions) && pf.questions.length > 0
                ? pf.questions
                : ((PRESET_FORM_QUESTIONS as any)[pf.id] || []);
              const respondentTag = pf.respondent === 'RESEARCHER' ? 'Pesquisador' : 'Paciente';
              const freqTag = pf.frequencyDescription || (pf.frequency ? getFrequencyLabel(pf.frequency) : 'Conforme protocolo');
              const baseDesc = pf.description ? String(pf.description).trim() : 'Instrumento eCRF';
              const fullDesc = baseDesc.includes('Preenchido por:')
                ? baseDesc
                : `${baseDesc} | Preenchido por: ${respondentTag} | Frequência: ${freqTag} | ProtocolFormId: ${pf.id}`;

              await prisma.form.create({
                data: {
                  projectId: newProject.id,
                  title: String(pf.title).trim(),
                  description: fullDesc,
                  questionsJson: JSON.stringify(questionsList),
                  expirationHours: 48,
                  allowLate: true,
                },
              });
            }
          }
        }
      } catch (err) {
        console.error('Erro ao auto-instanciar formulários do protocolo:', err);
      }
    }

    return NextResponse.json({ success: true, project: { ...newProject, members } });
  } catch (error) {
    console.error('Erro ao criar projeto:', error);
    return NextResponse.json({ error: 'Erro ao criar projeto.' }, { status: 500 });
  }
}
