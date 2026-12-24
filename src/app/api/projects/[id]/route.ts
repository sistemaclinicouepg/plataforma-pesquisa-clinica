import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { checkProjectPermission } from '@/lib/auth';
import { PRESET_FORM_QUESTIONS, getFrequencyLabel } from '@/lib/studyProtocol';

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const auth = await checkProjectPermission(id, false);
    if (!auth.authorized) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const currentUser = auth.user;
    const canViewAudit =
      currentUser.role === 'ADMIN' ||
      currentUser.email === 'admin@uepg.br' ||
      currentUser.email === 'pesquisadora@uepg.br' ||
      (auth.member as any)?.role === 'COORDINATOR';

    const project = await prisma.project.findUnique({
      where: { id },
      include: {
        consentForm: true,
        alerts: {
          orderBy: { createdAt: 'desc' },
          include: {
            participant: {
              select: {
                id: true,
                researchCode: true,
                patient: {
                  select: { fullName: true, phoneWhatsApp: true },
                },
              },
            },
          },
        },
        members: {
          include: {
            user: {
              select: { id: true, name: true, email: true, role: true },
            },
          },
        },
        participants: {
          include: {
            patient: true, // Dados clínicos e cadastrais
            signatures: true, // Assinaturas eletrônicas do TCLE
            sessions: {
              orderBy: { sessionNumber: 'asc' },
            },
            alerts: {
              orderBy: { createdAt: 'desc' },
            },
            responses: {
              include: {
                form: {
                  select: { id: true, title: true, description: true },
                },
              },
              orderBy: { submittedAt: 'desc' },
            },
          },
          orderBy: { researchCode: 'asc' },
        },
        forms: {
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!project) {
      return NextResponse.json({ error: 'Projeto não encontrado.' }, { status: 404 });
    }

    // Verificar se o usuário logado tem restrição de cegamento (Blinded)
    const currentMember = project.members.find(
      (m: { userId: string; isBlinded: boolean }) => m.userId === currentUser.id
    );
    const isBlinded = currentMember?.isBlinded ?? false;

    // Se for avaliador cego: oculta o grupo alocado, notas livres de intervenção do operador e trilha de auditoria
    const sanitizedParticipants = project.participants.map((p) => {
      if (isBlinded) {
        const blindedSessions = (p.sessions || []).map((s) => {
          // Preserva apenas tag oculta de cor (COLOR_DATA) para permitir aferição cega de cor sem vazar anotações do operador
          const colorMatch = (s.notes || '').match(/<!--\s*COLOR_DATA:[\s\S]*?-->/);
          return {
            ...s,
            operatorName: null,
            notes: colorMatch ? colorMatch[0] : null,
          };
        });
        return {
          ...p,
          group: 'OCULTO (Avaliador Cego)',
          sessions: blindedSessions,
        };
      }
      return p;
    });

    // Buscar ações da trilha de auditoria apenas para coordenadores/admins NÃO cegos
    let auditLogs: any[] = [];
    if (canViewAudit && !isBlinded) {
      auditLogs = await prisma.auditLog.findMany({
        where: {
          OR: [
            { projectId: id },
            { projectId: null },
          ],
        },
        orderBy: { createdAt: 'desc' },
      });
    }

    return NextResponse.json(
      {
        project: {
          ...project,
          auditLogs,
          participants: sanitizedParticipants,
        },
        currentUser,
        currentMember,
        isBlinded,
      },
      {
        headers: {
          'Cache-Control': 'private, no-cache, must-revalidate',
        },
      }
    );
  } catch (error) {
    console.error('Erro ao buscar detalhes do projeto:', error);
    return NextResponse.json(
      { error: 'Erro ao carregar detalhes do projeto.' },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const auth = await checkProjectPermission(id, true);
    if (!auth.authorized) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const body = await req.json();
    const { name, description, status, anamnesisTemplate } = body;

    const dataToUpdate: Record<string, any> = {};
    if (typeof name === 'string' && name.trim()) {
      dataToUpdate.name = name.trim();
    }
    if (typeof description !== 'undefined') {
      dataToUpdate.description = description?.trim() || null;
    }
    if (typeof status === 'string' && ['ACTIVE', 'COMPLETED', 'CANCELLED'].includes(status.toUpperCase())) {
      dataToUpdate.status = status.toUpperCase();
    }
    if (typeof anamnesisTemplate !== 'undefined') {
      dataToUpdate.anamnesisTemplate =
        typeof anamnesisTemplate === 'string'
          ? anamnesisTemplate
          : JSON.stringify(anamnesisTemplate);
    }

    const updated = await prisma.project.update({
      where: { id },
      data: dataToUpdate,
    });

    // Sincronizar formulários habilitados no protocolo eCRF com a tabela Form do banco
    if (typeof anamnesisTemplate !== 'undefined') {
      try {
        const parsedTpl =
          typeof anamnesisTemplate === 'string'
            ? JSON.parse(anamnesisTemplate)
            : anamnesisTemplate;
        const protocolForms = parsedTpl?.studyProtocol?.forms;
        if (Array.isArray(protocolForms)) {
          const existingForms = await prisma.form.findMany({
            where: { projectId: id },
            include: { _count: { select: { responses: true } } },
          });

          for (const pf of protocolForms) {
            if (!pf || !pf.enabled || !pf.title || pf.id === 'anamnesis' || pf.id === 'odontogram') {
              continue;
            }
            const cleanTitle = String(pf.title).trim();
            const questionsList =
              Array.isArray(pf.questions) && pf.questions.length > 0
                ? pf.questions
                : ((PRESET_FORM_QUESTIONS as any)[pf.id] || []);
            const respondentTag = pf.respondent === 'RESEARCHER' ? 'Pesquisador' : 'Paciente';
            const freqTag =
              pf.frequencyDescription ||
              (pf.frequency ? getFrequencyLabel(pf.frequency) : 'Conforme protocolo');
            const baseDesc = pf.description ? String(pf.description).trim() : 'Instrumento eCRF';
            const fullDesc = baseDesc.includes('Preenchido por:')
              ? baseDesc
              : `${baseDesc} | Preenchido por: ${respondentTag} | Frequência: ${freqTag} | ProtocolFormId: ${pf.id}`;

            const match = existingForms.find(
              (ef) =>
                ef.title.toLowerCase().trim() === cleanTitle.toLowerCase() ||
                (ef.description || '').includes(`ProtocolFormId: ${pf.id}`)
            );

            if (!match) {
              await prisma.form.create({
                data: {
                  projectId: id,
                  title: cleanTitle,
                  description: fullDesc,
                  questionsJson: JSON.stringify(questionsList),
                  expirationHours: 48,
                  allowLate: true,
                },
              });
            } else if (match._count.responses === 0 && questionsList.length > 0) {
              await prisma.form.update({
                where: { id: match.id },
                data: {
                  title: cleanTitle,
                  description: fullDesc,
                  questionsJson: JSON.stringify(questionsList),
                },
              });
            } else if (!(match.description || '').includes('Preenchido por:')) {
              await prisma.form.update({
                where: { id: match.id },
                data: { description: fullDesc },
              });
            }
          }
        }
      } catch (syncErr) {
        console.warn('Aviso ao sincronizar formulários do protocolo no PATCH:', syncErr);
      }
    }

    return NextResponse.json({ success: true, project: updated });
  } catch (error) {
    console.error('Erro ao atualizar projeto:', error);
    return NextResponse.json(
      { error: 'Erro ao atualizar dados do projeto.' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const auth = await checkProjectPermission(id, true);
    if (!auth.authorized) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    // Apenas Administradores do sistema podem excluir um projeto
    if (auth.user?.role !== 'ADMIN' && auth.user?.email !== 'admin@uepg.br') {
      return NextResponse.json(
        { error: 'Apenas o Administrador do sistema possui permissão para excluir um projeto.' },
        { status: 403 }
      );
    }

    const existingProject = await prisma.project.findUnique({
      where: { id },
      select: { id: true, name: true },
    });

    if (!existingProject) {
      return NextResponse.json({ error: 'Projeto não encontrado.' }, { status: 404 });
    }

    // Exclusão sequencial das dependências e do projeto (compatível com Neon HTTP Adapter)
    // 1. Excluir respostas e formulários eCRF
    const forms = await prisma.form.findMany({ where: { projectId: id }, select: { id: true } });
    const formIds = forms.map((f) => f.id);
    if (formIds.length > 0) {
      await prisma.formResponse.deleteMany({ where: { formId: { in: formIds } } });
      await prisma.form.deleteMany({ where: { id: { in: formIds } } });
    }

    // 2. Excluir assinaturas e formulário de consentimento TCLE
    const consent = await prisma.consentForm.findUnique({ where: { projectId: id }, select: { id: true } });
    if (consent) {
      await prisma.consentSignature.deleteMany({ where: { consentFormId: consent.id } });
      await prisma.consentForm.delete({ where: { id: consent.id } });
    }

    // 3. Excluir participantes e seus dados clínicos vinculados
    const participants = await prisma.participant.findMany({ where: { projectId: id }, select: { id: true } });
    const participantIds = participants.map((p) => p.id);
    if (participantIds.length > 0) {
      await prisma.clinicalAlert.deleteMany({ where: { participantId: { in: participantIds } } });
      await prisma.clinicalSession.deleteMany({ where: { participantId: { in: participantIds } } });
      await prisma.consentSignature.deleteMany({ where: { participantId: { in: participantIds } } });
      await prisma.formResponse.deleteMany({ where: { participantId: { in: participantIds } } });
      await prisma.participant.deleteMany({ where: { id: { in: participantIds } } });
    }

    // 4. Excluir alertas e auditorias restantes vinculadas ao projeto
    await prisma.clinicalAlert.deleteMany({ where: { projectId: id } });
    await prisma.auditLog.deleteMany({ where: { projectId: id } });

    // 5. Excluir membros vinculados
    await prisma.projectMember.deleteMany({ where: { projectId: id } });

    // 6. Excluir o projeto
    await prisma.project.delete({ where: { id } });

    return NextResponse.json({
      success: true,
      message: `Projeto "${existingProject.name}" excluído com sucesso.`,
    });
  } catch (error) {
    console.error('Erro ao excluir projeto:', error);
    return NextResponse.json(
      { error: 'Erro ao excluir projeto e suas dependências.' },
      { status: 500 }
    );
  }
}


