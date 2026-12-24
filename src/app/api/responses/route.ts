import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { encodeDetailedDiaryReport, encodeUnlockMeta, parseUnlockMeta } from '@/lib/unlockProtocol';

function isPainOrSymptomFormRecord(title?: string | null, description?: string | null): boolean {
  const t = (title || '').toLowerCase();
  const d = (description || '').toLowerCase();
  if (
    t.includes('oes') ||
    t.includes('eeo') ||
    t.includes('estética') ||
    t.includes('estetica') ||
    t.includes('satisfa') ||
    t.includes('ohip') ||
    t.includes('hábito') ||
    t.includes('habito')
  ) {
    return false;
  }
  return (
    t.includes('eva') ||
    t.includes('sensibil') ||
    t.includes('dor') ||
    t.includes('pós-op') ||
    t.includes('pos-op') ||
    t.includes('sintoma') ||
    d.includes('diário de sensibilidade') ||
    d.includes('sensibilidade dentinária')
  );
}

export async function GET(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: 'Não autorizado. Autenticação de pesquisador necessária.' },
        { status: 401 }
      );
    }
    const { searchParams } = new URL(req.url);
    const formId = searchParams.get('formId');
    const participantId = searchParams.get('participantId');
    const projectId = searchParams.get('projectId');

    const where: Record<string, unknown> = {};
    if (formId) where.formId = formId;
    if (participantId) where.participantId = participantId;
    if (projectId) where.form = { projectId };

    const responses = await prisma.formResponse.findMany({
      where,
      include: {
        form: {
          select: {
            id: true,
            title: true,
            questionsJson: true,
          },
        },
        participant: {
          select: {
            id: true,
            researchCode: true,
            patient: {
              select: { fullName: true },
            },
          },
        },
      },
      orderBy: { submittedAt: 'desc' },
    });

    const allResponses = [...responses];
    let participantSessions: any[] = [];

    // Se a consulta foi por um participante específico, também agrega as respostas de perguntas customizadas de anamnese do estudo e busca sessões atualizadas
    if (participantId) {
      try {
        participantSessions = await prisma.clinicalSession.findMany({
          where: { participantId },
          orderBy: { sessionNumber: 'asc' },
        });

        const part = await prisma.participant.findUnique({
          where: { id: participantId },
          include: {
            project: { select: { id: true, name: true, anamnesisTemplate: true } },
            patient: { select: { fullName: true } },
          },
        });

        if (part && part.project?.anamnesisTemplate) {
          const parsedTmpl = JSON.parse(part.project.anamnesisTemplate);
          const anQuestions = parsedTmpl.questions || [];
          if (Array.isArray(anQuestions) && anQuestions.length > 0) {
            let anAnswers: Record<string, any> = {};
            if (part.anamnesisData) {
              try {
                const parsedData = JSON.parse(part.anamnesisData);
                anAnswers = parsedData.answers || (typeof parsedData === 'object' ? parsedData : {});
              } catch {}
            }

            if (Object.keys(anAnswers).length > 0) {
              allResponses.unshift({
                id: `anamnesis_resp_${part.id}`,
                formId: `anamnesis_${part.project.id}`,
                participantId: part.id,
                answersJson: JSON.stringify(anAnswers),
                signatureData: null,
                isLate: false,
                submittedAt: part.createdAt,
                form: {
                  id: `anamnesis_${part.project.id}`,
                  title: 'Ficha de Anamnese & Critérios de Participação',
                  questionsJson: JSON.stringify(anQuestions),
                },
                participant: {
                  id: part.id,
                  researchCode: part.researchCode,
                  patient: {
                    fullName: part.patient.fullName,
                  },
                },
              } as any);
            }
          }
        }
      } catch (anErr) {
        console.warn('Erro ao carregar respostas de anamnese no GET /api/responses:', anErr);
      }
    }

    return NextResponse.json({ responses: allResponses, sessions: participantSessions });
  } catch (error) {
    console.error('Erro ao buscar respostas:', error);
    return NextResponse.json(
      { error: 'Erro ao buscar respostas de formulários.' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const {
      formId,
      participantId,
      answers,
      signatureData,
      isLate,
      sessionNumber: reqSessionNumber,
      timePoint: reqTimePoint,
      occurrenceLabel,
    } = await req.json();

    // Exige formId explícito (evita gravar no formulário errado de outro projeto)
    const targetFormId = formId;
    if (!targetFormId) {
      return NextResponse.json(
        { error: 'O identificador do formulário (formId) é obrigatório.' },
        { status: 400 }
      );
    }

    // Tratar envio de respostas para a ficha de anamnese do estudo
    if (participantId && targetFormId && String(targetFormId).startsWith('anamnesis_')) {
      const part = await prisma.participant.findUnique({
        where: { id: participantId },
        include: { sessions: true },
      });
      if (part) {
        // Bloqueio de edição para anamnese já concluída se não liberada pelo pesquisador
        if (part.anamnesisDone) {
          const allUnlockedForms = (part.sessions || []).flatMap(
            (s) => parseUnlockMeta(s.notes).unlockedForms
          );
          const isUnlocked =
            allUnlockedForms.includes(targetFormId) || allUnlockedForms.includes('anamnesis');
          if (!isUnlocked) {
            return NextResponse.json(
              {
                error:
                  'A ficha inicial de anamnese já foi gravada e está bloqueada para alterações. O pesquisador precisa liberar a edição no painel.',
              },
              { status: 403 }
            );
          }
        }

        let existingAnamnesis: any = {};
        try {
          existingAnamnesis = part.anamnesisData ? JSON.parse(part.anamnesisData) : {};
        } catch {}
        existingAnamnesis.answers = { ...(existingAnamnesis.answers || {}), ...(answers || {}) };
        await prisma.participant.update({
          where: { id: participantId },
          data: {
            anamnesisData: JSON.stringify(existingAnamnesis),
            anamnesisDone: true,
          },
        });
        return NextResponse.json({
          success: true,
          response: {
            id: `resp_${Date.now()}`,
            formId: targetFormId,
            participantId,
            isAnamnesis: true,
            submittedAt: new Date(),
          },
        });
      }
    }

    // Criação/validação longitudinal: preserva histórico (0h, 1h, 24h, 48h e Inicial/Final) sem sobrescrever respostas anteriores
    let response;
    const formMetaRecord = !String(targetFormId).startsWith('anamnesis_')
      ? await prisma.form.findUnique({
          where: { id: targetFormId },
          select: { id: true, projectId: true, title: true, description: true, questionsJson: true },
        })
      : null;
    const isPainDiaryForm = isPainOrSymptomFormRecord(
      formMetaRecord?.title,
      formMetaRecord?.description
    );

    const enrichedAnswers = {
      ...(answers || {}),
      ...(reqSessionNumber || reqTimePoint || occurrenceLabel
        ? {
            __meta: {
              sessionNumber: reqSessionNumber || null,
              timePoint: reqTimePoint || null,
              occurrenceLabel: occurrenceLabel || null,
            },
          }
        : {}),
    };

    if (participantId && targetFormId) {
      const existingResponses = await prisma.formResponse.findMany({
        where: { participantId, formId: targetFormId },
        orderBy: { submittedAt: 'asc' },
      });

      const partWithSessions = await prisma.participant.findUnique({
        where: { id: participantId },
        include: {
          sessions: { orderBy: { sessionNumber: 'asc' } },
          project: { select: { anamnesisTemplate: true } },
        },
      });

      const allSessions = partWithSessions?.sessions || [];
      const latestSess = allSessions[allSessions.length - 1] || null;
      const allUnlockedForms = allSessions.flatMap((s) => parseUnlockMeta(s.notes).unlockedForms);
      const allUnlockedMoments = allSessions.flatMap((s) => parseUnlockMeta(s.notes).unlockedMoments);
      const isFormUnlocked = allUnlockedForms.includes(targetFormId);

      // Verificar se o envio longitudinal é permitido mesmo quando já há resposta prévia
      let allowNewLongitudinalEntry = existingResponses.length === 0 || isFormUnlocked;

      if (!allowNewLongitudinalEntry && isPainDiaryForm && latestSess) {
        const sessMeta = parseUnlockMeta(latestSess.notes);
        if (reqTimePoint && sessMeta.unlockedMoments.includes(reqTimePoint)) {
          allowNewLongitudinalEntry = true;
        } else if (sessMeta.releaseMode !== 'MANUAL') {
          const hasPendingMoment =
            latestSess.painScore0h === null ||
            latestSess.painScore1h === null ||
            latestSess.painScore24h === null ||
            latestSess.painScore48h === null;
          if (hasPendingMoment) allowNewLongitudinalEntry = true;
        }
      }

      if (!allowNewLongitudinalEntry && !isPainDiaryForm) {
        const combinedText = `${formMetaRecord?.title || ''} ${formMetaRecord?.description || ''}`.toLowerCase();
        const isLongitudinalInstrument =
          combinedText.includes('oes') ||
          combinedText.includes('eeo') ||
          combinedText.includes('estética') ||
          combinedText.includes('estetica') ||
          combinedText.includes('ohip') ||
          combinedText.includes('hábito') ||
          combinedText.includes('habito') ||
          combinedText.includes('a cada') ||
          combinedText.includes('semanal') ||
          combinedText.includes('diário') ||
          combinedText.includes('diario') ||
          combinedText.includes('inicial e');
        if (isLongitudinalInstrument && allSessions.length > existingResponses.length) {
          allowNewLongitudinalEntry = true;
        }
      }

      // Pesquisador autenticado na cadeira clínica sempre pode registrar nova medição longitudinal da sessão
      const currentResearcher = await getCurrentUser();
      if (currentResearcher) {
        allowNewLongitudinalEntry = true;
      }

      if (!allowNewLongitudinalEntry) {
        return NextResponse.json(
          {
            error:
              'Este questionário já foi enviado anteriormente e está bloqueado para edições. Caso seja necessário responder novamente, solicite a liberação ao pesquisador responsável.',
          },
          { status: 403 }
        );
      }

      // Sempre cria um NOVO registro FormResponse para preservar toda a série histórica longitudinal (0h/1h/24h/48h e Inicial/Final)
      response = await prisma.formResponse.create({
        data: {
          formId: targetFormId,
          participantId,
          answersJson: JSON.stringify(enrichedAnswers),
          signatureData: signatureData || null,
          isLate: Boolean(isLate),
        },
      });

      // Re-travar automaticamente o formId ou momento desbloqueado após o envio (conformidade GCP)
      if (isFormUnlocked || (reqTimePoint && allUnlockedMoments.includes(reqTimePoint))) {
        for (const sess of allSessions) {
          const meta = parseUnlockMeta(sess.notes);
          const nextForms = meta.unlockedForms.filter((f) => f !== targetFormId);
          const nextMoments = reqTimePoint
            ? meta.unlockedMoments.filter((m) => m !== reqTimePoint)
            : meta.unlockedMoments;
          if (
            nextForms.length !== meta.unlockedForms.length ||
            nextMoments.length !== meta.unlockedMoments.length
          ) {
            const updatedNotes = encodeUnlockMeta(sess.notes, {
              unlockedForms: nextForms,
              unlockedMoments: nextMoments,
            });
            await prisma.clinicalSession.update({
              where: { id: sess.id },
              data: { notes: updatedNotes },
            });
          }
        }
      }
    } else {
      response = await prisma.formResponse.create({
        data: {
          formId: targetFormId,
          participantId: participantId || null,
          answersJson: JSON.stringify(enrichedAnswers),
          signatureData: signatureData || null,
          isLate: Boolean(isLate),
        },
      });
    }

    // Analisar respostas para Farmacovigilância em Tempo Real (Alerta Vermelho)
    // IMPORTANTE: Executado EXCLUSIVAMENTE em formulários de dor/sensibilidade/sintomas (evita falso alerta ao dar nota 10 em OES/Satisfação)
    let isRedAlert = false;
    let maxVasScore: number | null = null;
    let severeSymptomDesc = '';
    if (participantId && answers && typeof answers === 'object' && isPainDiaryForm && formMetaRecord) {
      const formRecord = formMetaRecord;

      if (formRecord) {
        for (const [k, val] of Object.entries(answers)) {
          if (k === '__meta') continue;
          const num =
            typeof val === 'number'
              ? val
              : typeof val === 'string' && !isNaN(Number(val)) && val.trim() !== ''
              ? Number(val)
              : null;
          if (num !== null && num >= 7 && num <= 10) {
            isRedAlert = true;
            if (maxVasScore === null || num > maxVasScore) maxVasScore = num;
          } else if (typeof val === 'string') {
            const lower = val.toLowerCase();
            if (
              lower.includes('muita dor') ||
              lower.includes('dor severa') ||
              lower.includes('queimação intensa') ||
              lower.includes('dor intensa') ||
              lower.includes('queimação moderada') ||
              lower.includes('queimação severa') ||
              lower.includes('irritação severa') ||
              lower.includes('irritação moderada') ||
              lower.includes('queimação gengival') ||
              lower.includes('irritação gengival') ||
              lower.includes('dor insuportável') ||
              lower.includes('afta') ||
              lower.includes('ulceração')
            ) {
              isRedAlert = true;
              if (!severeSymptomDesc) severeSymptomDesc = val;
            }
          }
        }

        if (isRedAlert) {
          const part = await prisma.participant.findUnique({
            where: { id: participantId },
            select: { id: true, researchCode: true, projectId: true },
          });

          if (part) {
            const isCritical =
              (maxVasScore !== null && maxVasScore >= 8) ||
              severeSymptomDesc.toLowerCase().includes('sever') ||
              severeSymptomDesc.toLowerCase().includes('insuport');
            const alertType =
              maxVasScore !== null && severeSymptomDesc
                ? 'SEVERE_PAIN_AND_BURNING'
                : maxVasScore !== null
                ? 'SEVERE_PAIN'
                : severeSymptomDesc.toLowerCase().includes('queimação') ||
                  severeSymptomDesc.toLowerCase().includes('irritação')
                ? 'GINGIVAL_BURNING'
                : 'ADVERSE_EVENT';

            const alertRecord = await prisma.clinicalAlert.create({
              data: {
                projectId: part.projectId,
                participantId: part.id,
                severity: isCritical ? 'CRITICAL' : 'SEVERE',
                alertType,
                painScore: maxVasScore,
                gingivalSensation: severeSymptomDesc || null,
                timePoint: 'eCRF',
                description: `[Alerta Questionário eCRF - ${formRecord.title}] Participante ${part.researchCode} reportou desfecho severo no formulário (${maxVasScore !== null ? `EVA: ${maxVasScore}/10` : 'Sintoma adverso'}${severeSymptomDesc ? `: "${severeSymptomDesc}"` : ''}).`,
                status: 'PENDING',
              },
            });

            // Registrar na Trilha de Auditoria (GCP / ICH E6)
            const reqHeaders = req.headers;
            const ipAddress =
              reqHeaders.get('x-forwarded-for')?.split(',')[0] ||
              reqHeaders.get('x-real-ip') ||
              '127.0.0.1';
            const userAgent = reqHeaders.get('user-agent') || 'Browser';

            await prisma.auditLog.create({
              data: {
                projectId: part.projectId,
                entityType: 'ClinicalAlert',
                entityId: alertRecord.id,
                action: 'CREATE',
                changedBy: `PARTICIPANTE (${part.researchCode})`,
                fieldName: `Formulário: ${formRecord.title}`,
                oldValue: null,
                newValue: `Alerta: ${alertType} (EVA: ${maxVasScore ?? 'N/A'}, Sintoma: ${severeSymptomDesc || 'N/A'})`,
                reason: 'Disparo automático de Alerta Vermelho Clínico a partir de resposta em questionário eCRF',
                ipAddress,
                userAgent,
              },
            });
          }
        }
      }
    }

    // Sincroniza automaticamente com a sessão clínica APENAS quando o formulário enviado for um diário de dor/sensibilidade (EVA)
    if (participantId && answers && typeof answers === 'object' && isPainDiaryForm) {
      try {
        const latestSession = reqSessionNumber
          ? await prisma.clinicalSession.findFirst({
              where: { participantId, sessionNumber: Number(reqSessionNumber) },
            })
          : await prisma.clinicalSession.findFirst({
              where: { participantId },
              orderBy: { sessionNumber: 'desc' },
            });

        if (latestSession) {
          let vasScore: number | null = null;
          let analgesicUsed: string | null = null;
          let analgesicDet: string | null = null;
          let painTypeVal: string | null = null;

          let formQuestions: any[] = [];
          if (formMetaRecord?.questionsJson) {
            try {
              formQuestions = JSON.parse(formMetaRecord.questionsJson);
            } catch {}
          }

          if (Array.isArray(formQuestions) && formQuestions.length > 0) {
            for (const q of formQuestions) {
              const val = answers[q.id];
              if (val !== undefined && val !== null && val !== '') {
                const lowerTitle = (q.title || '').toLowerCase();
                if (q.type === 'vas' || lowerTitle.includes('sensib') || lowerTitle.includes('dor')) {
                  const num = Number(val);
                  if (!isNaN(num)) vasScore = num;
                }
                if (
                  (q.type === 'boolean' || q.type === 'choice' || q.type === 'text') &&
                  (lowerTitle.includes('analgés') || lowerTitle.includes('analges') || lowerTitle.includes('medic') || lowerTitle.includes('reméd') || lowerTitle.includes('remed'))
                ) {
                  if (val === 'sim' || val === true || val === 'Sim') analgesicUsed = 'Sim';
                  else if (val === 'nao' || val === false || val === 'Não') analgesicUsed = 'Não';
                  else if (typeof val === 'string') analgesicDet = val;
                }
                if (q.type === 'choice' && (lowerTitle.includes('sensação') || lowerTitle.includes('tipo'))) {
                  const opt = q.options?.find((o: any) => String(o.value) === String(val));
                  painTypeVal = opt ? opt.label : String(val);
                }
              }
            }
          }

          // Fallback heurístico estrito (apenas chaves explicitamente de dor/sensibilidade)
          if (vasScore === null) {
            for (const [key, val] of Object.entries(answers)) {
              if (key === '__meta') continue;
              const k = key.toLowerCase();
              const num =
                typeof val === 'number'
                  ? val
                  : typeof val === 'string' && !isNaN(Number(val)) && val.trim() !== ''
                  ? Number(val)
                  : null;
              if (num !== null && !k.includes('gate') && (k.includes('vas') || k.includes('sens') || k.includes('dor'))) {
                vasScore = num;
              }
              if (!analgesicUsed && (k.includes('analgesic') || k.includes('remedio') || k.includes('medic'))) {
                if (val === 'sim' || val === true || val === 'Sim') analgesicUsed = 'Sim';
                else if (val === 'nao' || val === false || val === 'Não') analgesicUsed = 'Não';
                else if (typeof val === 'string') analgesicDet = val;
              }
              if (!painTypeVal && (k.includes('type') || k.includes('tipo'))) {
                painTypeVal = String(val);
              }
            }
          }

          if (vasScore !== null) {
            const rawDate = new Date(latestSession.sessionDate);
            const refDate =
              rawDate.getUTCHours() === 0 && rawDate.getUTCMinutes() === 0 && latestSession.createdAt
                ? new Date(latestSession.createdAt)
                : rawDate;
            const now = new Date();
            const elapsedHours = (now.getTime() - refDate.getTime()) / (1000 * 60 * 60);

            const sessionUpdate: Record<string, any> = {};
            let determinedTimePoint: '0h' | '1h' | '24h' | '48h' = '0h';

            if (reqTimePoint === '0h' || reqTimePoint === '1h' || reqTimePoint === '24h' || reqTimePoint === '48h') {
              determinedTimePoint = reqTimePoint;
            } else if (elapsedHours >= 36) {
              determinedTimePoint = '48h';
            } else if (elapsedHours >= 12) {
              determinedTimePoint = '24h';
            } else if (elapsedHours >= 0.5) {
              determinedTimePoint = '1h';
            } else {
              determinedTimePoint = '0h';
            }

            if (determinedTimePoint === '48h') sessionUpdate.painScore48h = vasScore;
            else if (determinedTimePoint === '24h') sessionUpdate.painScore24h = vasScore;
            else if (determinedTimePoint === '1h') sessionUpdate.painScore1h = vasScore;
            else sessionUpdate.painScore0h = vasScore;

            const currentNotes = encodeDetailedDiaryReport(latestSession.notes, {
              timePoint: determinedTimePoint,
              painScore: vasScore,
              painType: painTypeVal || undefined,
              usedAnalgesic: analgesicUsed || undefined,
              analgesicDetails: analgesicDet || undefined,
              submittedAt: now.toISOString(),
            });
            sessionUpdate.notes = currentNotes;

            await prisma.clinicalSession.update({
              where: { id: latestSession.id },
              data: sessionUpdate,
            });
          }
        }
      } catch (syncErr) {
        console.warn('Erro ao sincronizar relato com sessão clínica:', syncErr);
      }
    }

    return NextResponse.json({
      success: true,
      responseId: response.id,
      isRedAlert,
      maxVasScore,
      severeSymptomDesc: severeSymptomDesc || null,
    });
  } catch (error) {
    console.error('Erro ao salvar resposta do paciente:', error);
    return NextResponse.json(
      { error: 'Erro ao salvar resposta no banco de dados.' },
      { status: 500 }
    );
  }
}
