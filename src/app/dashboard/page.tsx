'use client';

import React, { useState, useEffect, useMemo, useRef, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import type { AnamnesisConfig, AnamnesisQuestion } from '@/app/anamnese/page';
import { OdontogramChart, ToothSelectorModal, ToothStatus } from '@/components/odontogram';
import { PatientDossierModal } from '@/components/PatientDossierModal';
import { StudySidebar } from '@/components/StudySidebar';
import {
  buildNumericCSVContent,
  buildUepgTemplateCSV,
  generateCodebookMarkdown,
  generateCodebookText,
  generateRAnalysisScript,
  generateSPSSSyntaxScript,
  generateGraphPadPrismFormat,
} from '@/lib/exportGenerators';
import { buildUepgExcelWorkbookBuffer } from '@/lib/exportExcelUepg';
import {
  parseStudyProtocol,
  StudyProtocolConfig,
  StudySessionProtocol,
  SessionClinicalModules,
  ResearchSpecialty,
  getRespondentLabel,
  getFrequencyLabel,
  PRESET_QUESTIONNAIRES_CATALOG,
  ColorAssessmentModel,
  COLOR_MODEL_OPTIONS,
  VITA_3D_SHADES,
} from '@/lib/studyProtocol';
import {
  parseUnlockMeta,
  extractDiaryMomentDetails,
  generateParticipantTabularExport,
  stripMetaFromNotes,
  SessionColorAssessmentData,
  parseColorAssessmentData,
  encodeColorAssessmentData,
} from '@/lib/unlockProtocol';
import { ClinicalTriageFields } from '@/components/ClinicalTriageFields';
import { RandomizationGroupSelector } from '@/components/RandomizationGroupSelector';
import {
  Stethoscope,
  ClipboardList,
  BarChart3,
  Users,
  Download,
  Copy,
  Lock,
  Unlock,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Clock,
  Calendar,
  Check,
  X,
  FileText,
  FileSpreadsheet,
  Award,
  Sparkles,
  Shuffle,
  MessageSquare,
  Search,
  Eye,
  EyeOff,
  Edit,
  Plus,
  Send,
  Zap,
  Info,
  Settings,
  HelpCircle,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  ExternalLink,
  ShieldCheck,
  CheckCircle,
  Phone,
  ShieldAlert,
  Activity,
  FileCode,
  History,
  RefreshCw,
  Sliders,
  MoreHorizontal,
  Menu,
  UserPlus,
  UserCheck,
  Play,
  Pause,
  RotateCcw,
  Trash2,
} from 'lucide-react';

type Patient = {
  id: string;
  fullName: string;
  cpf: string;
  email?: string | null;
  phoneWhatsApp: string;
  address?: string | null;
  dateOfBirth: string;
  biologicalSex: string;
  comorbidities: string | null;
  allergies: string | null;
  medications: string | null;
  chiefComplaint: string | null;
  expectations: string | null;
};

type ClinicalSession = {
  id: string;
  participantId: string;
  sessionNumber: number;
  sessionType: string;
  sessionDate: string;
  shadeRight: string | null;
  shadeLeft: string | null;
  painScore0h: number | null;
  painScore1h: number | null;
  painScore24h: number | null;
  painScore48h: number | null;
  gingivalIrritation: string | null;
  adverseEvents: string | null;
  operatorName: string | null;
  evaluatorName: string | null;
  notes: string | null;
};

type Participant = {
  id: string;
  researchCode: string;
  status: 'PENDING' | 'APPROVED' | 'EXCLUDED';
  exclusionReason: string | null;
  group: string | null;
  anamnesisDone: boolean;
  anamnesisData: string | null;
  patient: Patient;
  sessions?: ClinicalSession[];
  signatures?: Array<any>;
  responses?: Array<{
    id: string;
    formId: string;
    answersJson: string;
    submittedAt: string;
    isLate?: boolean;
    form?: {
      id: string;
      title: string;
      description?: string | null;
      questionsJson?: string;
    };
  }>;
};

type ProjectMember = {
  id: string;
  userId: string;
  role: string;
  isBlinded: boolean;
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
  };
};

type ClinicalAlertItem = {
  id: string;
  projectId: string;
  participantId: string;
  severity: string;
  alertType: string;
  painScore: number | null;
  gingivalSensation: string | null;
  timePoint: string | null;
  description: string;
  status: 'PENDING' | 'RESOLVED';
  resolvedAt: string | null;
  resolvedBy: string | null;
  resolutionNotes: string | null;
  createdAt: string;
  participant?: {
    id: string;
    researchCode: string;
    group?: string | null;
    patient?: {
      fullName: string;
      phoneWhatsApp?: string;
    };
  };
};

type AuditLogItem = {
  id: string;
  projectId: string;
  entityType: string;
  entityId: string;
  action: string;
  changedBy: string;
  userEmail: string;
  fieldName: string;
  oldValue: string | null;
  newValue: string | null;
  reason: string;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
};

type ProjectData = {
  id: string;
  name: string;
  description: string | null;
  status?: string | null;
  participants: Participant[];
  members: ProjectMember[];
  forms: Array<{
    id: string;
    title: string;
    description?: string | null;
    questionsJson?: string;
    responses?: Array<{ id: string; participantId: string; submittedAt: string; answersJson?: string }>;
  }>;
  isBlinded?: boolean;
  anamnesisTemplate?: string | null;
  alerts?: ClinicalAlertItem[];
  auditLogs?: AuditLogItem[];
};

type DynamicAnamnesisState = {
  chiefComplaint?: string;
  allergies?: string;
  odontogram: Record<string, string>; // dente (ex: "11") -> "HIGIDO" | "RESTAURADO" | "CARIE" | "AUSENTE" | "FACETA"
  periodontogram: {
    bleedingOnProbing: string;
    visiblePlaque: string;
    probingDepth: string;
    gingivalRecession: string;
    furcationOrMobility: string;
  };
  answers: Record<string, string>;
  clinicalNotes: string;
};

const initialDynamicAnamnesis: DynamicAnamnesisState = {
  chiefComplaint: '',
  allergies: '',
  odontogram: {},
  periodontogram: {
    bleedingOnProbing: '0-10%',
    visiblePlaque: '< 20%',
    probingDepth: '≤ 3mm',
    gingivalRecession: 'Ausente',
    furcationOrMobility: 'Ausente',
  },
  answers: {},
  clinicalNotes: '',
};

const VITA_CLASSICAL_SHADES = [
  'B1', 'A1', 'B2', 'D2', 'A2', 'C1', 'C2', 'D4',
  'A3', 'D3', 'B3', 'A3.5', 'B4', 'C3', 'A4', 'C4'
];

const getVitaSGU = (shade: string | null | undefined): number => {
  if (!shade) return 0;
  const idx = VITA_CLASSICAL_SHADES.indexOf(shade.toUpperCase().trim());
  return idx >= 0 ? idx + 1 : 0;
};

const SESSION_DEFINITIONS: Record<number, { title: string; subtitle: string; tag: string; defaultType: string }> = {
  1: {
    title: 'Sessão 1: Linha de Base & 1ª Intervenção',
    subtitle: 'Registro inicial, aplicação do protocolo clínico e monitoramento da dor pós-operatória (EVA 0-48h)',
    tag: 'S1',
    defaultType: 'BASELINE_INTERVENTION_1',
  },
  2: {
    title: 'Sessão 2: 2ª Intervenção Clínica',
    subtitle: 'Segunda intervenção do protocolo clínico e acompanhamento de sensibilidade e desfechos',
    tag: 'S2',
    defaultType: 'INTERVENTION_2',
  },
  3: {
    title: 'Sessão 3: Retorno de Acompanhamento',
    subtitle: 'Avaliação pós-tratamento: longevidade clínica, cicatrização e ausência de efeitos adversos',
    tag: 'R1',
    defaultType: 'FOLLOW_UP_1',
  },
  4: {
    title: 'Sessão 4: Avaliação Final e Encerramento',
    subtitle: 'Avaliação final de longevidade, eficácia clínica e encerramento do protocolo do participante',
    tag: 'R_FINAL',
    defaultType: 'FOLLOW_UP_FINAL',
  },
};

const getPainBadgeColor = (score: number) => {
  if (score === 0) return 'bg-emerald-100 text-emerald-800 border-emerald-300';
  if (score <= 3) return 'bg-amber-100 text-amber-800 border-amber-300';
  if (score <= 6) return 'bg-orange-100 text-orange-800 border-orange-300';
  return 'bg-red-100 text-red-800 border-red-300';
};

const formatPhoneDisplay = (phone?: string | null) => {
  if (!phone) return 'Sem telefone';
  const clean = phone.replace(/\D/g, '');
  if (clean.length === 11) {
    return `(${clean.slice(0, 2)}) ${clean.slice(2, 7)}-${clean.slice(7)}`;
  }
  if (clean.length === 10) {
    return `(${clean.slice(0, 2)}) ${clean.slice(2, 6)}-${clean.slice(6)}`;
  }
  return phone;
};

import {
  CLINICAL_WINDOWS,
  type ClinicalWindowConfig,
  type SessionWindowStatus,
  type ParticipantWindowsSummary,
  calculateSessionWindows,
} from '@/lib/sessionWindows';

export {
  CLINICAL_WINDOWS,
  type ClinicalWindowConfig,
  type SessionWindowStatus,
  type ParticipantWindowsSummary,
  calculateSessionWindows,
};

function DashboardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const projectIdParam = searchParams.get('projectId');

  const [project, setProject] = useState<ProjectData | null>(null);
  const projectRef = React.useRef<ProjectData | null>(null);
  React.useEffect(() => {
    projectRef.current = project;
  }, [project]);
  const studyProtocol = React.useMemo(
    () => parseStudyProtocol(project?.anamnesisTemplate),
    [project?.anamnesisTemplate]
  );
  const availableStudyGroups = React.useMemo(() => {
    const protoGroups = studyProtocol.groups || [];
    const participantGroups = (project?.participants || [])
      .map((p) => p.group)
      .filter((g): g is string => Boolean(g && g !== 'OCULTO (Avaliador Cego)' && g !== 'Pendente'));
    return Array.from(new Set([...protoGroups, ...participantGroups]));
  }, [studyProtocol.groups, project?.participants]);
  const [allProjects, setAllProjects] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<'active' | 'triage' | 'audit' | 'team' | 'export' | 'settings'>('active');
  const initialTabLoadedRef = useRef(false);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [isBlindedUser, setIsBlindedUser] = useState<boolean>(false);
  const [currentMemberRole, setCurrentMemberRole] = useState<string>('COORDINATOR');

  const isAdmin =
    currentUser?.role === 'ADMIN' ||
    currentUser?.email === 'admin@uepg.br' ||
    currentUser?.email === 'pesquisadora@uepg.br';

  const canManageStudy = isAdmin || currentMemberRole === 'COORDINATOR';

  // Estados do Editor da Trilha de Atendimento do Estudo
  const [showTrailEditorModal, setShowTrailEditorModal] = useState(false);
  const [trailSessions, setTrailSessions] = useState<StudySessionProtocol[]>([]);
  const [trailSpecialty, setTrailSpecialty] = useState<ResearchSpecialty>('GENERAL');
  const [savingTrail, setSavingTrail] = useState(false);
  const [trailSuccessMsg, setTrailSuccessMsg] = useState<string | null>(null);

  const openTrailEditor = () => {
    setTrailSessions(JSON.parse(JSON.stringify(studyProtocol.sessions || [])));
    setTrailSpecialty(studyProtocol.specialty || 'GENERAL');
    setTrailSuccessMsg(null);
    setShowTrailEditorModal(true);
  };

  const handleSaveTrail = async () => {
    if (!project?.id) return;
    try {
      setSavingTrail(true);
      setTrailSuccessMsg(null);

      const updatedProtocol: StudyProtocolConfig = {
        ...studyProtocol,
        specialty: trailSpecialty,
        totalSessions: trailSessions.length,
        sessions: trailSessions,
      };

      const res = await fetch(`/api/projects/${project.id}/anamnesis`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studyProtocol: updatedProtocol,
        }),
      });

      if (!res.ok) {
        throw new Error('Falha ao salvar trilha de atendimento no banco.');
      }

      // Atualiza o estado local do projeto imediatamente
      let existingTmpl: any = {};
      try {
        existingTmpl = project.anamnesisTemplate ? JSON.parse(project.anamnesisTemplate) : {};
      } catch {}
      existingTmpl.studyProtocol = updatedProtocol;
      const updatedProject = {
        ...project,
        anamnesisTemplate: JSON.stringify(existingTmpl),
      };
      setProject(updatedProject);
      projectRef.current = updatedProject;

      setTrailSuccessMsg('Trilha de atendimento salva com sucesso!');
      setTimeout(() => {
        setShowTrailEditorModal(false);
        setTrailSuccessMsg(null);
      }, 1500);
    } catch (err: any) {
      alert(err?.message || 'Erro ao salvar trilha de atendimento.');
    } finally {
      setSavingTrail(false);
    }
  };

  const handleSelectTab = (tab: 'active' | 'triage' | 'audit' | 'team' | 'export' | 'settings') => {
    setActiveTab(tab);
    if (project?.id && typeof window !== 'undefined') {
      try {
        sessionStorage.setItem(`uepg_tab_${project.id}`, tab);
      } catch (e) {}
      try {
        const url = new URL(window.location.href);
        url.searchParams.set('tab', tab);
        window.history.replaceState(null, '', url.pathname + url.search);
      } catch (e) {}
    }
  };

  // Estados da Trilha de Auditoria Regulatória GCP (Exclusivo Administrador)
  const [auditSearch, setAuditSearch] = useState('');
  const [auditEntityFilter, setAuditEntityFilter] = useState('ALL');

  // Estados de Busca e Filtro da Aba de Prontuários & Atendimento
  const [activeSearch, setActiveSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState<'ALL' | 'PENDING' | 'COMPLETED'>('ALL');

  // Menu Dropdown de Exportação Bioestatística
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Proteção: Apenas o Administrador pode visualizar a aba de auditoria
  useEffect(() => {
    if (activeTab === 'audit' && currentUser && !isAdmin) {
      setActiveTab('active');
    }
  }, [activeTab, currentUser, isAdmin]);

  // Modais de Triagem
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [selectedParticipant, setSelectedParticipant] = useState<Participant | null>(null);
  const [exclusionReason, setExclusionReason] = useState('');
  const [showNewPatientModal, setShowNewPatientModal] = useState(false);
  const [openAnamnesisAfterCreate, setOpenAnamnesisAfterCreate] = useState(true);

  // Edição de Dados do Estudo Clínico (Aba Configurações)
  const [editProjectName, setEditProjectName] = useState('');
  const [editProjectDesc, setEditProjectDesc] = useState('');
  const [editProjectStatus, setEditProjectStatus] = useState<'ACTIVE' | 'COMPLETED' | 'CANCELLED'>('ACTIVE');
  const [savingProjectEdit, setSavingProjectEdit] = useState(false);
  const [projectEditSuccess, setProjectEditSuccess] = useState(false);

  // Modal de Ficha Clínica & Anamnese do Projeto
  const [showAnamnesisModal, setShowAnamnesisModal] = useState(false);
  const [currentAnamnesisPart, setCurrentAnamnesisPart] = useState<Participant | null>(null);
  const [anamnesisData, setAnamnesisData] = useState<DynamicAnamnesisState>(initialDynamicAnamnesis);
  const [savingAnamnesis, setSavingAnamnesis] = useState(false);
  const [showToothSelectorModal, setShowToothSelectorModal] = useState(false);

  // Modal de Gestão de Equipe
  const [showAddMemberModal, setShowAddMemberModal] = useState(false);
  const [addMemberMode, setAddMemberMode] = useState<'select' | 'manual'>('select');
  const [systemResearchers, setSystemResearchers] = useState<Array<{ id: string; name: string; email: string; role: string }>>([]);
  const [loadingResearchers, setLoadingResearchers] = useState(false);
  const [researcherSearchQuery, setResearcherSearchQuery] = useState('');
  const [selectedResearcherId, setSelectedResearcherId] = useState('');
  const [newMemberEmail, setNewMemberEmail] = useState('');
  const [newMemberRole, setNewMemberRole] = useState('EVALUATOR');
  const [newMemberBlinded, setNewMemberBlinded] = useState(true);
  const [addingMember, setAddingMember] = useState(false);
  const [memberError, setMemberError] = useState<string | null>(null);

  // Modal de Alocação de Randomização / Grupos
  const [showAllocationModal, setShowAllocationModal] = useState(false);
  const [allocatingParticipant, setAllocatingParticipant] = useState<Participant | null>(null);
  const [allocatedGroupInput, setAllocatedGroupInput] = useState('');
  const [newGroupInputInModal, setNewGroupInputInModal] = useState('');
  const [savingAllocation, setSavingAllocation] = useState(false);
  const [savingStudyGroups, setSavingStudyGroups] = useState(false);
  const [selectedAdmissionGroup, setSelectedAdmissionGroup] = useState('');

  // Modal de Linha do Tempo & Sessões Longitudinais
  const [showTimelineModal, setShowTimelineModal] = useState(false);
  const [timelineParticipant, setTimelineParticipant] = useState<Participant | null>(null);

  // Modal de Questionários & eCRF do Paciente
  const [showResponsesModal, setShowResponsesModal] = useState(false);
  const [responsesParticipant, setResponsesParticipant] = useState<Participant | null>(null);
  const [overrideBlindedView, setOverrideBlindedView] = useState<boolean | null>(null);
  const [responsesModalTab, setResponsesModalTab] = useState<'scales' | 'forms' | 'export'>('scales');
  const [unlockingAction, setUnlockingAction] = useState<string | null>(null);
  const [copiedTSV, setCopiedTSV] = useState(false);

  // Modal de Prontuário Clínico & Dossiê Completo do Paciente (Anamnese, Odontograma, Histórico)
  const [showDossierModal, setShowDossierModal] = useState(false);
  const [dossierParticipant, setDossierParticipant] = useState<Participant | null>(null);

  const openPatientDossier = (part: Participant) => {
    setDossierParticipant(part);
    setShowDossierModal(true);
  };

  const currentDossierParticipant = useMemo(() => {
    if (!dossierParticipant || !project?.participants) return dossierParticipant;
    return (project.participants as Participant[]).find((p) => p.id === dossierParticipant.id) || dossierParticipant;
  }, [dossierParticipant, project?.participants]);

  const currentResponsesParticipant = useMemo(() => {
    if (!responsesParticipant) return null;
    const fromProject = (project?.participants as Participant[] | undefined)?.find((p) => p.id === responsesParticipant.id);
    if (!fromProject) return responsesParticipant;
    return {
      ...fromProject,
      ...responsesParticipant,
      responses: (responsesParticipant.responses && responsesParticipant.responses.length > 0)
        ? responsesParticipant.responses
        : (fromProject.responses || []),
      sessions: (responsesParticipant.sessions && responsesParticipant.sessions.length > 0)
        ? responsesParticipant.sessions
        : (fromProject.sessions || []),
    };
  }, [responsesParticipant, project?.participants]);

  // Menu dropdown de mais ações da linha do participante
  const [activeRowMenu, setActiveRowMenu] = useState<string | null>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('.row-actions-dropdown')) {
        setActiveRowMenu(null);
      }
    };
    if (activeRowMenu) {
      document.addEventListener('mousedown', handleOutsideClick);
      return () => document.removeEventListener('mousedown', handleOutsideClick);
    }
  }, [activeRowMenu]);

  const [refreshingResponses, setRefreshingResponses] = useState(false);

  const handleOpenResponses = (part: Participant, defaultTab?: 'forms' | 'scales' | 'export') => {
    const tabParam = defaultTab ? `&tab=${defaultTab}` : '';
    router.push(`/resultados?participantId=${part.id}&projectId=${project?.id || ''}${tabParam}`);
  };

  const handleToggleUnlock = async (
    participantId: string,
    sessionNumber: number,
    action: 'UNLOCK_MOMENT' | 'LOCK_MOMENT' | 'UNLOCK_ALL' | 'SET_MODE',
    moment?: '0h' | '1h' | '24h' | '48h',
    mode?: 'AUTO' | 'MANUAL'
  ) => {
    try {
      setUnlockingAction(`${sessionNumber}-${moment || action}`);
      const res = await fetch(`/api/participants/${participantId}/unlock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionNumber, action, moment, mode }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.session) {
          setProject((prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              participants: (prev.participants || []).map((p) => {
                if (p.id !== participantId) return p;
                return {
                  ...p,
                  sessions: (p.sessions || []).map((s) =>
                    s.id === data.session.id ? { ...s, ...data.session } : s
                  ),
                };
              }),
            };
          });
          setResponsesParticipant((prev) => {
            if (!prev || prev.id !== participantId) return prev;
            return {
              ...prev,
              sessions: (prev.sessions || []).map((s) =>
                s.id === data.session.id ? { ...s, ...data.session } : s
              ),
            };
          });
        }
      }
    } catch (err) {
      console.error('Erro ao atualizar liberação da sessão:', err);
    } finally {
      setUnlockingAction(null);
    }
  };

  const handleToggleUnlockForm = async (
    participantId: string,
    formId: string,
    action: 'UNLOCK_FORM' | 'LOCK_FORM'
  ) => {
    try {
      setUnlockingAction(`form-${formId}`);
      const res = await fetch(`/api/participants/${participantId}/unlock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, formId }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.session) {
          setProject((prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              participants: (prev.participants || []).map((p) => {
                if (p.id !== participantId) return p;
                return {
                  ...p,
                  sessions: (p.sessions || []).map((s) =>
                    s.id === data.session.id ? { ...s, ...data.session } : s
                  ),
                };
              }),
            };
          });
          setResponsesParticipant((prev) => {
            if (!prev || prev.id !== participantId) return prev;
            return {
              ...prev,
              sessions: (prev.sessions || []).map((s) =>
                s.id === data.session.id ? { ...s, ...data.session } : s
              ),
            };
          });
        }
      }
    } catch (err) {
      console.error('Erro ao alternar liberação de questionário:', err);
    } finally {
      setUnlockingAction(null);
    }
  };

  // Modal de Registro/Edição de Sessão Clínica (Trilha de Atendimento)
  const [showSessionModal, setShowSessionModal] = useState(false);
  const [sessionStep, setSessionStep] = useState<number>(1);
  const [currentSessionParticipant, setCurrentSessionParticipant] = useState<Participant | null>(null);
  const [gelTimerSeconds, setGelTimerSeconds] = useState<number>(0);
  const [gelTimerRunning, setGelTimerRunning] = useState<boolean>(false);

  useEffect(() => {
    let interval: NodeJS.Timeout | null = null;
    if (gelTimerRunning) {
      interval = setInterval(() => {
        setGelTimerSeconds((prev) => prev + 1);
      }, 1000);
    } else if (!gelTimerRunning && gelTimerSeconds !== 0 && interval) {
      clearInterval(interval);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [gelTimerRunning, gelTimerSeconds]);

  const [currentSessionForm, setCurrentSessionForm] = useState<{
    participantId: string;
    sessionNumber: number;
    sessionType: string;
    sessionDate: string;
    shadeRight: string;
    shadeLeft: string;
    painScore0h: number;
    painScore1h: number | null;
    painScore24h: number | null;
    painScore48h: number | null;
    gingivalIrritation: string;
    adverseEvents: string;
    operatorName: string;
    evaluatorName: string;
    notes: string;
    justification?: string;
  }>({
    participantId: '',
    sessionNumber: 1,
    sessionType: 'BASELINE_INTERVENTION_1',
    sessionDate: new Date().toISOString().split('T')[0],
    shadeRight: 'A3',
    shadeLeft: 'A3',
    painScore0h: 0,
    painScore1h: null,
    painScore24h: null,
    painScore48h: null,
    gingivalIrritation: 'Ausente',
    adverseEvents: '',
    operatorName: '',
    evaluatorName: '',
    notes: '',
    justification: '',
  });
  const [colorAssessment, setColorAssessment] = useState<SessionColorAssessmentData>({
    modelsUsed: ['VITA_CLASSICAL'],
    vitaClassical: {
      shadeRight: 'A3',
      sguRight: 9,
      shadeLeft: 'A3',
      sguLeft: 9,
    },
    vita3D: {
      sguRight: 5,
      labelRight: '5 (1M1)',
      sguLeft: 5,
      labelLeft: '5 (1M1)',
    },
    easyshade: {
      rightL: null,
      rightA: null,
      rightB: null,
      leftL: null,
      leftA: null,
      leftB: null,
    },
  });
  const [savingSession, setSavingSession] = useState(false);
  const [sessionFormAnswers, setSessionFormAnswers] = useState<Record<string, Record<string, any>>>({});

  const handleSetSessionFormAnswer = (formId: string, qId: string, value: any) => {
    setSessionFormAnswers((prev) => ({
      ...prev,
      [formId]: {
        ...(prev[formId] || {}),
        [qId]: value,
      },
    }));
  };

  const handleDeleteForm = async (formId: string, title: string) => {
    if (!confirm(`Tem certeza que deseja excluir o formulário "${title}" deste estudo? Esta ação removerá o questionário e quaisquer respostas associadas.`)) return;
    try {
      const res = await fetch(`/api/forms?id=${formId}`, { method: 'DELETE' });
      if (res.ok) {
        loadProject(true);
      } else {
        const err = await res.json().catch(() => ({}));
        alert(err.error || 'Erro ao excluir formulário.');
      }
    } catch (e) {
      alert('Erro de conexão ao excluir formulário.');
    }
  };

  // Form Novo / Seleção de Paciente
  const [patientModalMode, setPatientModalMode] = useState<'select' | 'new'>('select');
  const [existingPatients, setExistingPatients] = useState<Array<any>>([]);
  const [loadingExistingPatients, setLoadingExistingPatients] = useState(false);
  const [patientSearchQuery, setPatientSearchQuery] = useState('');
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);
  const [selectedPatientAdmissionData, setSelectedPatientAdmissionData] = useState({
    chiefComplaint: '',
    allergies: '',
  });
  const [savingPatient, setSavingPatient] = useState(false);
  const [newPatientData, setNewPatientData] = useState({
    fullName: '',
    cpf: '',
    phoneWhatsApp: '',
    dateOfBirth: '1998-01-01',
    biologicalSex: 'Feminino',
    comorbidities: '',
    allergies: '',
    medications: '',
    chiefComplaint: '',
    expectations: '',
  });

  // Estados para Edição de Dados Cadastrais do Paciente (Audit Trail GCP / ICH E6)
  const [showEditPatientModal, setShowEditPatientModal] = useState(false);
  const [editingParticipant, setEditingParticipant] = useState<Participant | null>(null);
  const [editPatientData, setEditPatientData] = useState({
    fullName: '',
    cpf: '',
    email: '',
    phoneWhatsApp: '',
    address: '',
    dateOfBirth: '1998-01-01',
    biologicalSex: 'Feminino',
    comorbidities: '',
    allergies: '',
    medications: '',
    chiefComplaint: '',
    expectations: '',
  });
  const [editPatientReason, setEditPatientReason] = useState('');
  const [savingPatientEdit, setSavingPatientEdit] = useState(false);

  const applyProjectData = (data: any) => {
    if (!data?.project) return;
    setProject(data.project);
    setIsBlindedUser(Boolean(data.isBlinded || data.currentMember?.isBlinded));
    setCurrentMemberRole(data.currentMember?.role || 'COORDINATOR');

    if (data.currentUser) {
      setCurrentUser(data.currentUser);
      try {
        localStorage.setItem('uepg_cached_user', JSON.stringify(data.currentUser));
      } catch (e) {}
    }

    // Salva no cache local para renderização instantânea em 0 ms nas próximas visitas (SWR)
    try {
      localStorage.setItem(`uepg_cached_project_${data.project.id}`, JSON.stringify(data.project));
      if (data.currentUser?.id) {
        localStorage.setItem(`uepg_cached_last_project_${data.currentUser.id}`, JSON.stringify(data.project));
      }
      localStorage.setItem('uepg_cached_last_project', JSON.stringify(data.project));
    } catch (e) {}

    // Seleção de aba inteligente (apenas na carga inicial da tela).
    // Durante recarregamentos e ações clínicas em segundo plano, preserva integralmente a aba atual do usuário!
    const approvedCount = (data.project.participants || []).filter((p: any) => p.status === 'APPROVED').length;
    const pendingCount = (data.project.participants || []).filter((p: any) => p.status === 'PENDING').length;

    if (!initialTabLoadedRef.current) {
      initialTabLoadedRef.current = true;
      const tabParam = searchParams.get('tab');
      if (tabParam && ['active', 'triage', 'audit', 'team', 'export', 'settings'].includes(tabParam)) {
        setActiveTab(tabParam as any);
      } else {
        const savedTab = typeof window !== 'undefined' ? sessionStorage.getItem(`uepg_tab_${data.project.id}`) : null;
        if (savedTab && ['active', 'triage', 'audit', 'team', 'export', 'settings'].includes(savedTab)) {
          setActiveTab(savedTab as any);
        } else if (approvedCount === 0 && pendingCount > 0) {
          setActiveTab('triage');
        } else {
          setActiveTab('active');
        }
      }
    }

    if (timelineParticipant) {
      const updated = data.project.participants?.find(
        (p: Participant) => p.id === timelineParticipant.id
      );
      if (updated) setTimelineParticipant(updated);
    }

    if (responsesParticipant) {
      const updated = data.project.participants?.find(
        (p: Participant) => p.id === responsesParticipant.id
      );
      if (updated) setResponsesParticipant(updated);
    }
  };

  const fetchWithRetry = async (url: string, timeoutMs: number = 15000, maxRetries: number = 1): Promise<Response> => {
    let lastError: any = null;
    const authToken = typeof window !== 'undefined' ? localStorage.getItem('uepg_auth_token') : null;
    const reqHeaders: Record<string, string> = {
      'Cache-Control': 'no-cache',
    };
    if (authToken) {
      reqHeaders['Authorization'] = `Bearer ${authToken}`;
    }

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetch(url, {
          signal: controller.signal,
          cache: 'no-store',
          credentials: 'include',
          headers: reqHeaders,
        });
        clearTimeout(timer);
        if (!res.ok && res.status >= 500 && attempt < maxRetries) {
          console.warn(`[API] Tentativa ${attempt + 1} para ${url} retornou status ${res.status}. Tentando novamente em 1s...`);
          await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
          continue;
        }
        return res;
      } catch (err: any) {
        clearTimeout(timer);
        lastError = err;
        console.warn(`[API] Tentativa ${attempt + 1} para ${url} falhou: ${err.message || err.name}.`);
        if (attempt < maxRetries) {
          await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
          continue;
        }
      }
    }
    throw lastError;
  };

  const loadProject = async (silent: boolean = false) => {
    setLoadError(null);
    try {
      const hasExistingData = Boolean(projectRef.current || project);
      if (!silent && !hasExistingData) {
        setLoading(true);
      } else {
        setIsRefreshing(true);
      }

      let pId = projectIdParam;

      // Se não há projectIdParam na URL, tenta o último projeto conhecido em cache para paralelizar
      if (!pId && typeof window !== 'undefined') {
        try {
          const cachedLastStr = localStorage.getItem('uepg_cached_last_project');
          if (cachedLastStr) {
            const parsedLast = JSON.parse(cachedLastStr);
            if (parsedLast?.id) {
              pId = parsedLast.id;
            }
          }
        } catch {}
      }

      if (pId) {
        // Dispara a lista de projetos em segundo plano se ainda não foi carregada
        if (allProjects.length === 0) {
          fetchWithRetry('/api/projects', 15000, 1)
            .then(async (listRes) => {
              if (listRes.status === 401 && typeof window !== 'undefined') {
                localStorage.removeItem('uepg_auth_token');
                localStorage.removeItem('uepg_cached_user');
                window.location.href = `/login?from=${encodeURIComponent(window.location.pathname + window.location.search)}`;
                return;
              }
              if (listRes.ok) {
                const listData = await listRes.json();
                if (listData.projects) {
                  setAllProjects(listData.projects.map((p: any) => ({ id: p.id, name: p.name })));
                }
                if (listData.currentUser) {
                  setCurrentUser(listData.currentUser);
                }
              }
            })
            .catch((e) => console.warn('Aviso: busca em segundo plano de projetos falhou:', e));
        }

        const resProject = await fetchWithRetry(`/api/projects/${pId}`, 15000, 1);

        if (resProject.status === 401) {
          if (typeof window !== 'undefined') {
            localStorage.removeItem('uepg_auth_token');
            localStorage.removeItem('uepg_cached_user');
            window.location.href = `/login?from=${encodeURIComponent(window.location.pathname + window.location.search)}`;
          }
          return;
        }

        if (resProject.ok) {
          const data = await resProject.json();
          projectRef.current = data.project;
          applyProjectData(data);
        } else {
          const errData = await resProject.json().catch(() => ({}));
          if (!projectRef.current) {
            setLoadError(errData.error || 'Erro ao carregar dados do projeto.');
          }
        }
      } else {
        const listRes = await fetchWithRetry('/api/projects', 35000, 2);

        if (listRes.status === 401) {
          if (typeof window !== 'undefined') {
            window.location.href = `/login?from=${encodeURIComponent(window.location.pathname + window.location.search)}`;
          }
          return;
        }

        if (listRes.ok) {
          const listData = await listRes.json();
          if (listData.projects) {
            setAllProjects(listData.projects.map((p: any) => ({ id: p.id, name: p.name })));
          }
          if (listData.currentUser) {
            setCurrentUser(listData.currentUser);
          }
          if (listData.projects?.[0]?.id) {
            const firstRes = await fetchWithRetry(`/api/projects/${listData.projects[0].id}`, 35000, 2);
            if (firstRes.ok) {
              const firstData = await firstRes.json();
              projectRef.current = firstData.project;
              applyProjectData(firstData);
            }
          }
        } else {
          const errData = await listRes.json().catch(() => ({}));
          if (!projectRef.current) {
            setLoadError(errData.error || 'Erro ao carregar lista de projetos.');
          }
        }
      }
    } catch (err: any) {
      console.error('Erro ao carregar projeto:', err);
      if (!projectRef.current) {
        if (err.name === 'AbortError') {
          setLoadError('A conexão com o banco de dados demorou para responder. Clique para tentar novamente.');
        } else {
          setLoadError('Não foi possível conectar ao banco de dados no momento.');
        }
      }
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    // 0. Interceptar auth_token da URL se fornecido no redirecionamento do login
    if (typeof window !== 'undefined') {
      try {
        const urlParams = new URLSearchParams(window.location.search);
        const urlToken = urlParams.get('auth_token');
        if (urlToken) {
          localStorage.setItem('uepg_auth_token', urlToken);
          const isHttps = window.location.protocol === 'https:';
          const secureFlag = isHttps ? '; Secure; SameSite=None' : '; SameSite=Lax';
          document.cookie = `auth_session=${urlToken}; path=/; max-age=604800${secureFlag}`;
          document.cookie = `auth_token_client=${urlToken}; path=/; max-age=604800${secureFlag}`;
          urlParams.delete('auth_token');
          const cleanQuery = urlParams.toString();
          const cleanPath = window.location.pathname + (cleanQuery ? `?${cleanQuery}` : '');
          window.history.replaceState({}, '', cleanPath);
        }
      } catch (e) {}
    }

    let hasRestoredFromCache = false;

    // 1. Carregamento seguro via Cache Local particionado por usuário (0 ms)
    if (typeof window !== 'undefined') {
      try {
        const cachedUserStr = localStorage.getItem('uepg_cached_user');
        let currentCachedUser: any = null;
        if (cachedUserStr) {
          currentCachedUser = JSON.parse(cachedUserStr);
          if (currentCachedUser) {
            setCurrentUser(currentCachedUser);
          }
        }

        const cachedKey = projectIdParam
          ? `uepg_cached_project_${projectIdParam}`
          : currentCachedUser?.id
          ? `uepg_cached_last_project_${currentCachedUser.id}`
          : 'uepg_cached_last_project';

        let cachedStr = cachedKey ? localStorage.getItem(cachedKey) : null;
        if (!cachedStr && !projectIdParam) {
          cachedStr = localStorage.getItem('uepg_cached_last_project');
        }

        if (cachedStr) {
          const cached = JSON.parse(cachedStr);
          if (cached && cached.id) {
            const isUserAdmin = currentCachedUser?.role === 'ADMIN' || currentCachedUser?.email === 'admin@uepg.br';
            const isMember =
              !currentCachedUser ||
              isUserAdmin ||
              cached.members?.some(
                (m: any) =>
                  m.userId === currentCachedUser.id ||
                  m.user?.id === currentCachedUser.id ||
                  m.user?.email === currentCachedUser.email
              );

            if (isMember) {
              setProject(cached);
              projectRef.current = cached;
              setLoading(false); // Exibe o projeto imediatamente sem travar a interface!
              hasRestoredFromCache = true;
              const approvedCount = (cached.participants || []).filter((p: any) => p.status === 'APPROVED').length;
              const pendingCount = (cached.participants || []).filter((p: any) => p.status === 'PENDING').length;
              const savedTab = sessionStorage.getItem(`uepg_tab_${cached.id}`);
              if (savedTab && ['active', 'triage', 'audit', 'team', 'export', 'settings'].includes(savedTab)) {
                setActiveTab(savedTab as any);
              } else if (approvedCount === 0 && pendingCount > 0) {
                setActiveTab('triage');
              }
            }
          }
        }
      } catch (e) {
        console.warn('Erro ao ler cache do projeto:', e);
      }
    }

    // Valida o usuário autenticado de forma independente
    const currentAuthToken = typeof window !== 'undefined' ? localStorage.getItem('uepg_auth_token') : null;
    fetch('/api/auth/me', {
      credentials: 'include',
      headers: currentAuthToken ? { Authorization: `Bearer ${currentAuthToken}` } : {},
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.user) {
          setCurrentUser(data.user);
          try {
            localStorage.setItem('uepg_cached_user', JSON.stringify(data.user));
          } catch (e) {}
        }
      })
      .catch(() => {});

    // Se restaurou do cache, carrega silenciosamente em segundo plano
    loadProject(hasRestoredFromCache);

    const handleFocus = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        loadProject(true);
      }
    };
    window.addEventListener('visibilitychange', handleFocus);
    window.addEventListener('focus', handleFocus);

    return () => {
      window.removeEventListener('visibilitychange', handleFocus);
      window.removeEventListener('focus', handleFocus);
    };
  }, [projectIdParam]);

  // Ações de Edição do Projeto no Dashboard
  const openEditProjectModal = () => {
    if (!project) return;
    setEditProjectName(project.name);
    setEditProjectDesc(project.description || '');
    setEditProjectStatus(
      project.status === 'COMPLETED' ? 'COMPLETED' : project.status === 'CANCELLED' ? 'CANCELLED' : 'ACTIVE'
    );
    handleSelectTab('settings');
  };

  useEffect(() => {
    if (!project) return;
    if (searchParams.get('newPatient') === 'true') {
      setShowNewPatientModal(true);
    }
    if (searchParams.get('newMember') === 'true') {
      setShowAddMemberModal(true);
    }
    if (searchParams.get('editProject') === 'true' || searchParams.get('tab') === 'settings') {
      openEditProjectModal();
    }
    const participantParam = searchParams.get('participantId') || searchParams.get('dossier');
    if (participantParam && project.participants) {
      const found = (project.participants as Participant[]).find(
        (p) => p.id === participantParam || p.researchCode?.toLowerCase() === participantParam.toLowerCase()
      );
      if (found) {
        openPatientDossier(found);
      }
    }
  }, [project, searchParams]);

  const handleSaveProjectEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project || !editProjectName.trim()) return;

    try {
      setSavingProjectEdit(true);
      const authToken = typeof window !== 'undefined' ? localStorage.getItem('uepg_auth_token') : null;
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers['Authorization'] = `Bearer ${authToken}`;

      const res = await fetch(`/api/projects/${project.id}`, {
        method: 'PATCH',
        headers,
        credentials: 'include',
        body: JSON.stringify({
          name: editProjectName.trim(),
          description: editProjectDesc.trim() || null,
          status: editProjectStatus,
        }),
      });

      if (res.ok) {
        const updated = {
          ...project,
          name: editProjectName.trim(),
          description: editProjectDesc.trim() || null,
          status: editProjectStatus,
        };
        setProject(updated);
        projectRef.current = updated;
        setProjectEditSuccess(true);
        setTimeout(() => setProjectEditSuccess(false), 4000);

        setAllProjects((prev) =>
          prev.map((p) => (p.id === project.id ? { ...p, name: editProjectName.trim() } : p))
        );

        if (typeof window !== 'undefined') {
          try {
            localStorage.setItem(`uepg_cached_project_${project.id}`, JSON.stringify(updated));
            const cachedList = localStorage.getItem('uepg_cached_projects');
            if (cachedList) {
              const parsed = JSON.parse(cachedList);
              const nextList = parsed.map((p: any) =>
                p.id === project.id
                  ? {
                      ...p,
                      name: editProjectName.trim(),
                      description: editProjectDesc.trim() || null,
                      status: editProjectStatus,
                    }
                  : p
              );
              localStorage.setItem('uepg_cached_projects', JSON.stringify(nextList));
            }
          } catch (e) {}
        }
      } else {
        const err = await res.json().catch(() => ({}));
        alert(err.error || 'Erro ao salvar alterações do projeto.');
      }
    } catch (err) {
      console.error('Erro ao atualizar projeto:', err);
      alert('Erro de conexão ao salvar alterações do projeto.');
    } finally {
      setSavingProjectEdit(false);
    }
  };

  // Ações de Membros da Equipe & Cegamento
  const handleToggleBlinded = async (memberId: string, currentVal: boolean) => {
    if (!project) return;
    try {
      const res = await fetch(`/api/projects/${project.id}/members`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ memberId, isBlinded: !currentVal }),
      });
      if (res.ok) {
        loadProject();
      }
    } catch (err) {
      console.error('Erro ao alterar cegamento:', err);
    }
  };

  const handleChangeMemberRole = async (memberId: string, newRole: string) => {
    if (!project) return;
    try {
      const res = await fetch(`/api/projects/${project.id}/members`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ memberId, role: newRole }),
      });
      if (res.ok) {
        loadProject();
      }
    } catch (err) {
      console.error('Erro ao alterar papel:', err);
    }
  };

  const handleRemoveMember = async (memberId: string) => {
    if (!project) return;
    if (!confirm('Deseja realmente remover este pesquisador da equipe?')) return;

    try {
      const res = await fetch(`/api/projects/${project.id}/members?memberId=${memberId}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        loadProject();
      }
    } catch (err) {
      console.error('Erro ao remover membro:', err);
    }
  };

  // Carregamento de pesquisadores da plataforma ao abrir modal de membros
  useEffect(() => {
    if (showAddMemberModal) {
      setLoadingResearchers(true);
      fetch('/api/team')
        .then((res) => res.json())
        .then((data) => {
          if (data.users) {
            setSystemResearchers(data.users);
            const memberIds = new Set((project?.members || []).map((m: any) => m.userId || m.user?.id));
            const memberEmails = new Set((project?.members || []).map((m: any) => (m.user?.email || '').toLowerCase()));
            const available = (data.users || []).filter(
              (u: any) => !memberIds.has(u.id) && !memberEmails.has((u.email || '').toLowerCase())
            );
            if (available.length > 0) {
              setSelectedResearcherId(available[0].id);
              setNewMemberEmail(available[0].email);
            }
          }
        })
        .catch((e) => console.error('Erro ao buscar pesquisadores:', e))
        .finally(() => setLoadingResearchers(false));
    }
  }, [showAddMemberModal, project?.members]);

  // Carregamento de pacientes existentes ao abrir o modal de pacientes
  useEffect(() => {
    if (showNewPatientModal) {
      setLoadingExistingPatients(true);
      fetch('/api/patients')
        .then((res) => res.json())
        .then((data) => {
          if (data.patients) {
            setExistingPatients(data.patients);
          }
        })
        .catch((e) => console.error('Erro ao buscar pacientes:', e))
        .finally(() => setLoadingExistingPatients(false));
    }
  }, [showNewPatientModal]);

  const availableResearchers = useMemo(() => {
    const memberIds = new Set((project?.members || []).map((m: any) => m.userId || m.user?.id));
    const memberEmails = new Set((project?.members || []).map((m: any) => (m.user?.email || '').toLowerCase()));
    return systemResearchers.filter(
      (u) => !memberIds.has(u.id) && !memberEmails.has((u.email || '').toLowerCase())
    );
  }, [systemResearchers, project?.members]);

  const filteredAvailableResearchers = useMemo(() => {
    const q = researcherSearchQuery.trim().toLowerCase();
    if (!q) return availableResearchers;
    return availableResearchers.filter(
      (u) =>
        (u.name || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q)
    );
  }, [availableResearchers, researcherSearchQuery]);

  const filteredExistingPatients = useMemo(() => {
    const q = patientSearchQuery.trim().toLowerCase();
    if (!q) return existingPatients;
    return existingPatients.filter(
      (p) =>
        (p.fullName || '').toLowerCase().includes(q) ||
        (p.cpf || '').includes(q) ||
        (p.phoneWhatsApp || '').includes(q)
    );
  }, [existingPatients, patientSearchQuery]);

  const selectedPatient = useMemo(() => {
    if (!selectedPatientId) return null;
    return existingPatients.find((p) => p.id === selectedPatientId) || null;
  }, [existingPatients, selectedPatientId]);

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project) return;

    let targetEmail = newMemberEmail.trim();
    let targetUserId: string | undefined = undefined;

    if (addMemberMode === 'select') {
      const selected = systemResearchers.find((u) => u.id === selectedResearcherId);
      if (!selected) {
        setMemberError('Selecione um pesquisador cadastrado.');
        return;
      }
      targetEmail = selected.email;
      targetUserId = selected.id;
    } else {
      if (!targetEmail) {
        setMemberError('Informe o e-mail do pesquisador.');
        return;
      }
    }

    try {
      setAddingMember(true);
      setMemberError(null);

      const res = await fetch(`/api/projects/${project.id}/members`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: targetUserId,
          email: targetEmail,
          role: newMemberRole,
          isBlinded: newMemberBlinded,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Erro ao adicionar membro.');
      }

      setShowAddMemberModal(false);
      setNewMemberEmail('');
      setSelectedResearcherId('');
      loadProject();
    } catch (err: any) {
      setMemberError(err.message);
    } finally {
      setAddingMember(false);
    }
  };

  // Ações de Triagem
  const handleApprove = async (participantId: string) => {
    // 1. Atualização otimista imediata na interface (0 ms de espera!)
    setProject((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        participants: (prev.participants || []).map((p) =>
          p.id === participantId ? { ...p, status: 'APPROVED' } : p
        ),
      };
    });
    handleSelectTab('active');

    try {
      const authToken = typeof window !== 'undefined' ? localStorage.getItem('uepg_auth_token') : null;
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers['Authorization'] = `Bearer ${authToken}`;

      const res = await fetch(`/api/participants/${participantId}`, {
        method: 'PATCH',
        headers,
        credentials: 'include',
        body: JSON.stringify({ status: 'APPROVED' }),
      });

      if (res.ok) {
        loadProject(true);
      } else {
        const errorData = await res.json().catch(() => ({}));
        alert(errorData.error || 'Erro ao incluir participante.');
        loadProject(true);
      }
    } catch (e) {
      console.error('Erro ao aprovar:', e);
      alert('Erro de comunicação ao incluir participante.');
      loadProject(true);
    }
  };

  const handleOpenReject = (part: Participant) => {
    setSelectedParticipant(part);
    setExclusionReason('');
    setShowRejectModal(true);
  };

  const handleConfirmReject = async () => {
    if (!selectedParticipant || !exclusionReason.trim()) return;

    const partId = selectedParticipant.id;
    const reason = exclusionReason.trim();

    // Fecha o modal imediatamente
    setShowRejectModal(false);
    setSelectedParticipant(null);

    // Atualização otimista imediata
    setProject((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        participants: (prev.participants || []).map((p) =>
          p.id === partId ? { ...p, status: 'EXCLUDED', exclusionReason: reason } : p
        ),
      };
    });

    try {
      const authToken = typeof window !== 'undefined' ? localStorage.getItem('uepg_auth_token') : null;
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers['Authorization'] = `Bearer ${authToken}`;

      const res = await fetch(`/api/participants/${partId}`, {
        method: 'PATCH',
        headers,
        credentials: 'include',
        body: JSON.stringify({
          status: 'EXCLUDED',
          exclusionReason: reason,
        }),
      });

      if (res.ok) {
        loadProject(true);
      } else {
        const errorData = await res.json().catch(() => ({}));
        alert(errorData.error || 'Erro ao recusar participante.');
        loadProject(true);
      }
    } catch (e) {
      console.error('Erro ao excluir:', e);
      loadProject(true);
    }
  };

  // Ações de Alocação de Grupos (Randomização)
  const handleOpenAllocation = (part: Participant) => {
    setAllocatingParticipant(part);
    setAllocatedGroupInput(part.group || '');
    setNewGroupInputInModal('');
    setShowAllocationModal(true);
  };

  const handleSaveProjectGroups = async (updatedGroups: string[]) => {
    if (!project) return;
    try {
      setSavingStudyGroups(true);
      const currentProtocol = parseStudyProtocol(project.anamnesisTemplate);
      const updatedProtocol = {
        ...currentProtocol,
        groups: Array.from(new Set(updatedGroups.map((g) => g.trim()).filter(Boolean))),
      };

      let baseTemplate: Record<string, unknown> = {};
      try {
        baseTemplate = project.anamnesisTemplate ? JSON.parse(project.anamnesisTemplate) : {};
      } catch {
        baseTemplate = {};
      }

      const newTemplateString = JSON.stringify({
        ...baseTemplate,
        studyProtocol: updatedProtocol,
      });

      // Atualiza estado local imediatamente
      setProject((prev) => (prev ? { ...prev, anamnesisTemplate: newTemplateString } : prev));

      const authToken = typeof window !== 'undefined' ? localStorage.getItem('uepg_auth_token') : null;
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers['Authorization'] = `Bearer ${authToken}`;

      await fetch(`/api/projects/${project.id}`, {
        method: 'PATCH',
        headers,
        credentials: 'include',
        body: JSON.stringify({ anamnesisTemplate: newTemplateString }),
      });
    } catch (e) {
      console.error('Erro ao salvar grupos do estudo:', e);
    } finally {
      setSavingStudyGroups(false);
    }
  };

  const handleAddNewStudyGroup = async (groupName: string) => {
    const clean = groupName.trim();
    if (!clean) return;
    setAllocatedGroupInput(clean);
    setNewGroupInputInModal('');
    if (!availableStudyGroups.includes(clean)) {
      const updated = [...availableStudyGroups, clean];
      await handleSaveProjectGroups(updated);
    }
  };

  const handleRemoveStudyGroup = async (groupToRemove: string) => {
    const updated = availableStudyGroups.filter((g) => g !== groupToRemove);
    if (allocatedGroupInput === groupToRemove) {
      setAllocatedGroupInput('');
    }
    await handleSaveProjectGroups(updated);
  };

  const handleApplyGroupPreset = async (presetType: 'parallel' | 'split' | 'three') => {
    let presetGroups: string[] = [];
    if (presetType === 'parallel') {
      presetGroups = ['Grupo A: Controle', 'Grupo B: Teste'];
    } else if (presetType === 'split') {
      presetGroups = [
        'Direita: HP 6% / Esquerda: CP 37%',
        'Direita: CP 37% / Esquerda: HP 6%',
      ];
    } else if (presetType === 'three') {
      presetGroups = [
        'Grupo 1: Controle (Placebo)',
        'Grupo 2: Intervenção A',
        'Grupo 3: Intervenção B',
      ];
    }
    const combined = Array.from(new Set([...availableStudyGroups, ...presetGroups]));
    if (presetGroups.length > 0 && !allocatedGroupInput) {
      setAllocatedGroupInput(presetGroups[0]);
    }
    await handleSaveProjectGroups(combined);
  };

  const handleAutoRandomize = () => {
    if (!availableStudyGroups || availableStudyGroups.length === 0) return;

    // Detecta se os grupos já estão pré-formatados como pares de Boca Dividida (ex: "Direita: HP 6% / Esquerda: CP 37%")
    const hasPreformattedSplitGroups = availableStudyGroups.some(
      (g) => /direit[oa]/i.test(g) && /esquerd[oa]/i.test(g)
    );
    const isSplitMouth = studyProtocol.studyDesign === 'SPLIT_MOUTH';

    if (isSplitMouth && !hasPreformattedSplitGroups && availableStudyGroups.length >= 2) {
      const gA = availableStudyGroups[0];
      const gB = availableStudyGroups[1];
      const combos = [
        `Direito: ${gA} | Esquerdo: ${gB}`,
        `Direito: ${gB} | Esquerdo: ${gA}`,
      ];
      // Randomização em blocos permutados (tamanho de bloco = 4) para preservar Allocation Concealment (CONSORT Item 9)
      const allocatedCount = (project?.participants || []).filter((p) => combos.includes(p.group || '')).length;
      const blockPos = allocatedCount % 4;
      const blockStart = allocatedCount - blockPos;
      const currentBlockParticipants = (project?.participants || [])
        .filter((p) => combos.includes(p.group || ''))
        .slice(blockStart);
      const c1InBlock = currentBlockParticipants.filter((p) => p.group === combos[0]).length;
      const c2InBlock = currentBlockParticipants.filter((p) => p.group === combos[1]).length;
      const rem1 = Math.max(0, 2 - c1InBlock);
      const rem2 = Math.max(0, 2 - c2InBlock);
      const totalRem = rem1 + rem2;
      const selectedCombo =
        totalRem === 0
          ? combos[Math.random() < 0.5 ? 0 : 1]
          : Math.random() < rem1 / totalRem
          ? combos[0]
          : combos[1];
      setAllocatedGroupInput(selectedCombo);
      return;
    }

    // Randomização em Blocos Permutados (bloco = 2 * K grupos) com probabilidade ponderada pelos slots restantes no bloco atual
    // Evita previsibilidade determinística antes do sorteio (CONSORT Item 9 - Allocation Concealment)
    const k = availableStudyGroups.length;
    const blockSize = k * 2;
    const allocatedList = (project?.participants || []).filter(
      (p) => p.group && availableStudyGroups.includes(p.group)
    );
    const blockStart = allocatedList.length - (allocatedList.length % blockSize);
    const currentBlock = allocatedList.slice(blockStart);

    const weightedPool: string[] = [];
    for (const grp of availableStudyGroups) {
      const usedInBlock = currentBlock.filter((p) => p.group === grp).length;
      const slotsLeft = Math.max(0, 2 - usedInBlock);
      for (let s = 0; s < slotsLeft; s++) weightedPool.push(grp);
    }

    const poolToUse = weightedPool.length > 0 ? weightedPool : availableStudyGroups;
    const arr = new Uint32Array(1);
    const randIndex =
      typeof crypto !== 'undefined' && crypto.getRandomValues
        ? crypto.getRandomValues(arr)[0] % poolToUse.length
        : Math.floor(Math.random() * poolToUse.length);
    setAllocatedGroupInput(poolToUse[randIndex]);
  };

  const handleSaveAllocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allocatingParticipant) return;

    const partId = allocatingParticipant.id;
    const newGroup = allocatedGroupInput.trim();

    // Fecha o modal e atualiza a interface instantaneamente
    setShowAllocationModal(false);
    setAllocatingParticipant(null);

    setProject((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        participants: (prev.participants || []).map((p) =>
          p.id === partId ? { ...p, group: newGroup } : p
        ),
      };
    });

    // Se o grupo informado for novo, persiste nos grupos do estudo para reutilização em outros pacientes
    if (newGroup && !availableStudyGroups.includes(newGroup)) {
      handleSaveProjectGroups([...availableStudyGroups, newGroup]);
    }

    try {
      setSavingAllocation(true);
      const authToken = typeof window !== 'undefined' ? localStorage.getItem('uepg_auth_token') : null;
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers['Authorization'] = `Bearer ${authToken}`;

      const res = await fetch(`/api/participants/${partId}`, {
        method: 'PATCH',
        headers,
        credentials: 'include',
        body: JSON.stringify({ group: newGroup }),
      });

      if (res.ok) {
        loadProject(true);
      } else {
        const errorData = await res.json().catch(() => ({}));
        alert(errorData.error || 'Erro ao salvar alocação de grupo.');
        loadProject(true);
      }
    } catch (err) {
      console.error('Erro ao salvar alocação:', err);
      alert('Erro de comunicação ao salvar alocação.');
      loadProject(true);
    } finally {
      setSavingAllocation(false);
    }
  };

  // Cadastro ou Vínculo de Paciente
  const handleSaveNewPatient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project) return;

    if (patientModalMode === 'select' && !selectedPatientId) {
      alert('Selecione um paciente cadastrado na lista para vincular ao estudo.');
      return;
    }

    try {
      setSavingPatient(true);
      const authToken = typeof window !== 'undefined' ? localStorage.getItem('uepg_auth_token') : null;
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers['Authorization'] = `Bearer ${authToken}`;

      const payload =
        patientModalMode === 'select'
          ? {
              patientId: selectedPatientId,
              projectId: project.id,
              chiefComplaint: selectedPatientAdmissionData.chiefComplaint,
              allergies: selectedPatientAdmissionData.allergies,
              group: selectedAdmissionGroup || undefined,
            }
          : {
              ...newPatientData,
              projectId: project.id,
              group: selectedAdmissionGroup || undefined,
            };

      const res = await fetch('/api/patients', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        const result = await res.json();
        setShowNewPatientModal(false);
        setSelectedPatientId(null);
        setSelectedAdmissionGroup('');
        setPatientSearchQuery('');
        setNewPatientData({
          fullName: '',
          cpf: '',
          phoneWhatsApp: '',
          dateOfBirth: '1998-01-01',
          biologicalSex: 'Feminino',
          comorbidities: '',
          allergies: '',
          medications: '',
          chiefComplaint: '',
          expectations: '',
        });

        // Atualização otimista imediata no estado local do projeto para aparecer instantaneamente
        if (result.participant) {
          setProject((prev) => {
            if (!prev) return prev;
            const existing = prev.participants || [];
            if (existing.some((p: any) => p.id === result.participant.id)) return prev;
            return {
              ...prev,
              participants: [...existing, result.participant],
            };
          });
        }

        // Alterna imediatamente para a aba de Triagem para exibir o voluntário recém-adicionado
        handleSelectTab('triage');

        // Sincroniza em segundo plano sem travar o usuário
        loadProject(true);

        if (openAnamnesisAfterCreate && result.participant) {
          openAnamnesisModal(result.participant);
        }
      } else {
        const errorData = await res.json().catch(() => ({}));
        alert(errorData.error || 'Erro ao cadastrar ou vincular paciente.');
      }
    } catch (e: any) {
      console.error('Erro ao cadastrar paciente:', e);
      alert(e.message || 'Erro de rede ao cadastrar paciente.');
    } finally {
      setSavingPatient(false);
    }
  };

  // Abertura e Salvamento de Edição de Dados Cadastrais do Paciente
  const handleOpenEditPatient = (part: Participant) => {
    setEditingParticipant(part);
    const p = part.patient;
    const dobFormatted = p.dateOfBirth
      ? new Date(p.dateOfBirth).toISOString().split('T')[0]
      : '1998-01-01';

    setEditPatientData({
      fullName: p.fullName || '',
      cpf: p.cpf || '',
      email: p.email || '',
      phoneWhatsApp: p.phoneWhatsApp || '',
      address: p.address || '',
      dateOfBirth: dobFormatted,
      biologicalSex: p.biologicalSex || 'Feminino',
      comorbidities: p.comorbidities || '',
      allergies: p.allergies || '',
      medications: p.medications || '',
      chiefComplaint: p.chiefComplaint || '',
      expectations: p.expectations || '',
    });
    setEditPatientReason('');
    setShowEditPatientModal(true);
  };

  const handleSaveEditPatient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingParticipant || !project) return;
    if (!editPatientReason.trim()) {
      alert('A justificativa da alteração é obrigatória para conformidade com a Trilha de Auditoria (GCP/ICH E6).');
      return;
    }

    const patientId = editingParticipant.patient.id;
    const updatedPatientData = { ...editPatientData };

    // Fecha o modal e atualiza a interface imediatamente
    setShowEditPatientModal(false);
    setEditingParticipant(null);

    setProject((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        participants: (prev.participants || []).map((p) =>
          p.patient.id === patientId
            ? { ...p, patient: { ...p.patient, ...updatedPatientData } }
            : p
        ),
      };
    });

    try {
      setSavingPatientEdit(true);
      const authToken = typeof window !== 'undefined' ? localStorage.getItem('uepg_auth_token') : null;
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers['Authorization'] = `Bearer ${authToken}`;

      const res = await fetch('/api/patients', {
        method: 'PATCH',
        headers,
        credentials: 'include',
        body: JSON.stringify({
          patientId,
          projectId: project.id,
          reason: editPatientReason.trim(),
          ...updatedPatientData,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Erro ao atualizar dados cadastrais.');
      }

      loadProject(true);
    } catch (err: any) {
      console.error('Erro ao atualizar dados cadastrais do paciente:', err);
      alert(err?.message || 'Erro de comunicação ao salvar alterações.');
      loadProject(true);
    } finally {
      setSavingPatientEdit(false);
    }
  };


  // Abrir e Salvar Anamnese
  const openAnamnesisModal = (part: Participant) => {
    setCurrentAnamnesisPart(part);
    if (part.anamnesisData) {
      try {
        const parsed = JSON.parse(part.anamnesisData);
        if (parsed && (parsed.answers !== undefined || parsed.odontogram !== undefined || parsed.periodontogram !== undefined || parsed.chiefComplaint !== undefined)) {
          setAnamnesisData({
            chiefComplaint: parsed.chiefComplaint ?? part.patient?.chiefComplaint ?? '',
            allergies: parsed.allergies ?? part.patient?.allergies ?? '',
            odontogram: parsed.odontogram || {},
            periodontogram: parsed.periodontogram || initialDynamicAnamnesis.periodontogram,
            answers: parsed.answers || {},
            clinicalNotes: parsed.clinicalNotes || '',
          });
        } else {
          setAnamnesisData({
            chiefComplaint: parsed?.chiefComplaint ?? part.patient?.chiefComplaint ?? '',
            allergies: parsed?.allergies ?? part.patient?.allergies ?? '',
            odontogram: {},
            periodontogram: initialDynamicAnamnesis.periodontogram,
            answers: typeof parsed === 'object' ? parsed : {},
            clinicalNotes: parsed?.clinicalNotes || '',
          });
        }
      } catch {
        setAnamnesisData({
          ...initialDynamicAnamnesis,
          chiefComplaint: part.patient?.chiefComplaint || '',
          allergies: part.patient?.allergies || '',
        });
      }
    } else {
      setAnamnesisData({
        ...initialDynamicAnamnesis,
        chiefComplaint: part.patient?.chiefComplaint || '',
        allergies: part.patient?.allergies || '',
      });
    }
    setShowAnamnesisModal(true);
  };

  const handleSaveAnamnesis = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentAnamnesisPart) return;

    const partId = currentAnamnesisPart.id;
    const serializedData = JSON.stringify(anamnesisData);

    // Fecha o modal e atualiza o estado local em 0 ms!
    setShowAnamnesisModal(false);
    setCurrentAnamnesisPart(null);

    setProject((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        participants: (prev.participants || []).map((p) =>
          p.id === partId
            ? { ...p, anamnesisDone: true, anamnesisData: serializedData }
            : p
        ),
      };
    });

    try {
      setSavingAnamnesis(true);
      const authToken = typeof window !== 'undefined' ? localStorage.getItem('uepg_auth_token') : null;
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers['Authorization'] = `Bearer ${authToken}`;

      const res = await fetch(`/api/participants/${partId}`, {
        method: 'PATCH',
        headers,
        credentials: 'include',
        body: JSON.stringify({
          anamnesisDone: true,
          anamnesisData: serializedData,
        }),
      });

      if (res.ok) {
        loadProject(true);
      } else {
        const errorData = await res.json().catch(() => ({}));
        alert(errorData.error || 'Erro ao salvar ficha clínica / anamnese.');
        loadProject(true);
      }
    } catch (err) {
      console.error('Erro ao salvar anamnese:', err);
      alert('Falha de rede ao salvar anamnese.');
      loadProject(true);
    } finally {
      setSavingAnamnesis(false);
    }
  };

  // Abertura e Gravação de Sessões Clínicas
  const openSessionEditor = async (participant: Participant, sessionNumber: number) => {
    let existing = participant.sessions?.find((s) => s.sessionNumber === sessionNumber);
    const sessionTypes: Record<number, string> = {
      1: 'BASELINE_INTERVENTION_1',
      2: 'INTERVENTION_2',
      3: 'FOLLOW_UP_14D',
      4: 'FOLLOW_UP_30D',
    };
    const defaultType = sessionTypes[sessionNumber] || 'INTERVENTION';

    setCurrentSessionParticipant(participant);
    setSessionStep(1);
    setGelTimerRunning(false);
    setGelTimerSeconds(0);

    // Carregar respostas existentes de formulários do projeto para este participante
    const initialAnswers: Record<string, Record<string, any>> = {};
    (project?.forms || []).forEach((f) => {
      const resp = participant.responses?.find((r) => r.formId === f.id);
      if (resp?.answersJson) {
        try {
          initialAnswers[f.id] = JSON.parse(resp.answersJson);
        } catch {
          initialAnswers[f.id] = {};
        }
      } else {
        initialAnswers[f.id] = {};
      }
    });
    setSessionFormAnswers(initialAnswers);

    setCurrentSessionForm({
      participantId: participant.id,
      sessionNumber,
      sessionType: existing?.sessionType || defaultType,
      sessionDate: existing?.sessionDate
        ? new Date(existing.sessionDate).toISOString().split('T')[0]
        : new Date().toISOString().split('T')[0],
      shadeRight: existing?.shadeRight || '',
      shadeLeft: existing?.shadeLeft || '',
      painScore0h: existing?.painScore0h ?? 0,
      painScore1h: existing?.painScore1h ?? null,
      painScore24h: existing?.painScore24h ?? null,
      painScore48h: existing?.painScore48h ?? null,
      gingivalIrritation: existing?.gingivalIrritation || 'Ausente',
      adverseEvents: existing?.adverseEvents || '',
      operatorName: existing?.operatorName || '',
      evaluatorName: existing?.evaluatorName || '',
      notes: stripMetaFromNotes(existing?.notes),
      justification: '',
    });

    // Carregar ou inicializar modelos e aferições de cor detalhadas (VITA Classical, 3D e Easyshade)
    const savedColor = parseColorAssessmentData(existing?.notes);
    const protoSess = studyProtocol?.sessions?.find((s) => s.sessionNumber === sessionNumber);
    const hasSessionColorModule = protoSess?.clinicalModules?.colorGuide === true;
    const sessionConfiguredModels: ColorAssessmentModel[] = (
      protoSess?.clinicalModules?.colorModels && protoSess.clinicalModules.colorModels.length > 0
    ) ? protoSess.clinicalModules.colorModels : (hasSessionColorModule ? ['VITA_CLASSICAL'] : []);

    if (savedColor) {
      setColorAssessment({
        modelsUsed: savedColor.modelsUsed && savedColor.modelsUsed.length > 0 ? savedColor.modelsUsed : sessionConfiguredModels,
        vitaClassical: savedColor.vitaClassical || {
          shadeRight: existing?.shadeRight || 'A3',
          sguRight: getVitaSGU(existing?.shadeRight || 'A3'),
          shadeLeft: existing?.shadeLeft || 'A3',
          sguLeft: getVitaSGU(existing?.shadeLeft || 'A3'),
        },
        vita3D: savedColor.vita3D || {
          sguRight: 5,
          labelRight: '5 (1M1)',
          sguLeft: 5,
          labelLeft: '5 (1M1)',
        },
        easyshade: savedColor.easyshade || {
          rightL: null,
          rightA: null,
          rightB: null,
          leftL: null,
          leftA: null,
          leftB: null,
        },
      });
    } else {
      const shR = existing?.shadeRight || 'A3';
      const shL = existing?.shadeLeft || 'A3';
      setColorAssessment({
        modelsUsed: sessionConfiguredModels,
        vitaClassical: {
          shadeRight: shR,
          sguRight: getVitaSGU(shR),
          shadeLeft: shL,
          sguLeft: getVitaSGU(shL),
        },
        vita3D: {
          sguRight: 5,
          labelRight: '5 (1M1)',
          sguLeft: 5,
          labelLeft: '5 (1M1)',
        },
        easyshade: {
          rightL: null,
          rightA: null,
          rightB: null,
          leftL: null,
          leftA: null,
          leftB: null,
        },
      });
    }
    setShowSessionModal(true);

    // Consulta em tempo real para sincronizar quaisquer relatos submetidos pelo paciente no portal
    try {
      const res = await fetch(`/api/participants/${participant.id}/sessions`);
      if (res.ok) {
        const data = await res.json();
        if (data.sessions) {
          const fresh = (data.sessions as ClinicalSession[]).find((s) => s.sessionNumber === sessionNumber);
          if (fresh) {
            setCurrentSessionForm((prev) => ({
              ...prev,
              painScore0h: fresh.painScore0h ?? prev.painScore0h,
              painScore1h: fresh.painScore1h ?? prev.painScore1h,
              painScore24h: fresh.painScore24h ?? prev.painScore24h,
              painScore48h: fresh.painScore48h ?? prev.painScore48h,
              notes: fresh.notes ? stripMetaFromNotes(fresh.notes) : prev.notes,
              adverseEvents: fresh.adverseEvents || prev.adverseEvents,
            }));
          }
          setProject((prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              participants: (prev.participants || []).map((p) =>
                p.id === participant.id ? { ...p, sessions: data.sessions } : p
              ),
            };
          });
        }
      }
    } catch {}
  };

  const handleSaveSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentSessionForm.participantId) return;

    const protoSessOnSave = studyProtocol?.sessions?.find(
      (s) => s.sessionNumber === currentSessionForm.sessionNumber
    );
    const hasColorGuideOnSave = protoSessOnSave?.clinicalModules?.colorGuide === true;
    const activeColorModels = hasColorGuideOnSave ? (colorAssessment.modelsUsed || []) : [];
    const usesClassical = activeColorModels.includes('VITA_CLASSICAL');
    const uses3D = activeColorModels.includes('VITA_3D');
    const usesEasyshade = activeColorModels.includes('VITA_EASYSHADE');

    const finalShadeRight = usesClassical
      ? (colorAssessment.vitaClassical?.shadeRight || currentSessionForm.shadeRight || null)
      : null;
    const finalShadeLeft = usesClassical
      ? (colorAssessment.vitaClassical?.shadeLeft || currentSessionForm.shadeLeft || null)
      : null;

    const sanitizedColorPayload = {
      modelsUsed: activeColorModels,
      ...(usesClassical ? { vitaClassical: colorAssessment.vitaClassical } : {}),
      ...(uses3D ? { vita3D: colorAssessment.vita3D } : {}),
      ...(usesEasyshade ? { easyshade: colorAssessment.easyshade } : {}),
    };

    const notesWithColor =
      activeColorModels.length > 0
        ? encodeColorAssessmentData(currentSessionForm.notes, sanitizedColorPayload)
        : currentSessionForm.notes;

    const formData = {
      ...currentSessionForm,
      notes: notesWithColor,
      shadeRight: finalShadeRight,
      shadeLeft: finalShadeLeft,
    };

    try {
      setSavingSession(true);
      const authToken = typeof window !== 'undefined' ? localStorage.getItem('uepg_auth_token') : null;
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers['Authorization'] = `Bearer ${authToken}`;

      const res = await fetch(`/api/participants/${formData.participantId}/sessions`, {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify(formData),
      });

      if (res.ok) {
        // Gravar respostas dos formulários eCRF clínicos preenchidos pelo pesquisador durante o atendimento
        for (const [formId, answers] of Object.entries(sessionFormAnswers)) {
          if (answers && Object.keys(answers).length > 0) {
            try {
              await fetch('/api/responses', {
                method: 'POST',
                headers,
                credentials: 'include',
                body: JSON.stringify({
                  formId,
                  participantId: formData.participantId,
                  answers,
                  sessionNumber: formData.sessionNumber,
                }),
              });
            } catch (e) {
              console.warn('Erro ao salvar resposta de eCRF na sessão:', e);
            }
          }
        }
        // Fecha o modal apenas APÓS confirmação do servidor (evita perda dos dados digitados em caso de oscilação de rede na clínica)
        setShowSessionModal(false);
        loadProject(true);
      } else {
        const errorData = await res.json().catch(() => ({}));
        alert(errorData.error || 'Erro ao registrar sessão clínica. Seus dados continuam na tela para tentar novamente.');
      }
    } catch (err) {
      console.error('Erro ao salvar sessão clínica:', err);
      alert('Erro de conexão ao salvar a sessão clínica. Seus dados permanecem preenchidos — verifique a internet e clique em salvar novamente.');
    } finally {
      setSavingSession(false);
    }
  };

  const handleDeleteClinicalSession = async (participantId: string, sessionNumber: number) => {
    if (!confirm(`Deseja realmente excluir o registro da Sessão ${sessionNumber} deste participante? Esta ação ficará registrada na trilha de auditoria.`)) {
      return;
    }
    try {
      setSavingSession(true);
      const authToken = typeof window !== 'undefined' ? localStorage.getItem('uepg_auth_token') : null;
      const headers: Record<string, string> = {};
      if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
      const res = await fetch(
        `/api/participants/${participantId}/sessions?sessionNumber=${sessionNumber}`,
        { method: 'DELETE', headers, credentials: 'include' }
      );
      if (res.ok) {
        setShowSessionModal(false);
        loadProject(true);
      } else {
        const errData = await res.json().catch(() => ({}));
        alert(errData.error || 'Não foi possível excluir a sessão.');
      }
    } catch {
      alert('Erro de rede ao tentar excluir a sessão.');
    } finally {
      setSavingSession(false);
    }
  };

  const handleResolveClinicalAlert = async (alertId: string) => {
    const notes = prompt(
      'Descreva brevemente a conduta clínica adotada para resolver este alerta de farmacovigilância:',
      'Contato realizado com o voluntário e orientações clínicas prestadas.'
    );
    if (notes === null) return;
    try {
      const authToken = typeof window !== 'undefined' ? localStorage.getItem('uepg_auth_token') : null;
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
      const res = await fetch('/api/alerts', {
        method: 'PATCH',
        headers,
        credentials: 'include',
        body: JSON.stringify({
          alertId,
          status: 'RESOLVED',
          resolutionNotes: notes.trim() || 'Atendimento e suporte prestados pela equipe.',
        }),
      });
      if (res.ok) {
        loadProject(true);
      } else {
        alert('Erro ao resolver alerta clínico.');
      }
    } catch {
      alert('Falha de rede ao resolver alerta.');
    }
  };

  const handleRestoreExcludedParticipant = async (partId: string) => {
    if (!confirm('Deseja reintegrar este candidato para a fila de triagem (PENDING)?')) return;
    try {
      const authToken = typeof window !== 'undefined' ? localStorage.getItem('uepg_auth_token') : null;
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
      const res = await fetch(`/api/participants/${partId}`, {
        method: 'PATCH',
        headers,
        credentials: 'include',
        body: JSON.stringify({ status: 'PENDING', exclusionReason: null }),
      });
      if (res.ok) loadProject(true);
    } catch {
      alert('Erro ao reintegrar candidato.');
    }
  };

  // Exportação Principal em Excel (.XLSX) Fiel ao Modelo UEPG (6 abas separadas e formatadas com fórmulas)
  const exportToExcel = async () => {
    if (!project) return;
    try {
      const participantsData = project.participants.map((p) => ({
        researchCode: p.researchCode,
        fullName: !isBlindedUser ? p.patient.fullName : null,
        biologicalSex: p.patient.biologicalSex,
        dateOfBirth: p.patient.dateOfBirth,
        status: p.status,
        group: p.group,
        sessions: p.sessions?.map((s) => ({
          sessionNumber: s.sessionNumber,
          sessionDate: s.sessionDate,
          shadeRight: s.shadeRight,
          shadeLeft: s.shadeLeft,
          painScore0h: s.painScore0h,
          painScore1h: s.painScore1h,
          painScore24h: s.painScore24h,
          painScore48h: s.painScore48h,
          gingivalIrritation: s.gingivalIrritation,
          adverseEvents: s.adverseEvents,
          notes: s.notes,
        })),
        responses: p.responses?.map((r) => ({
          id: r.id,
          formId: r.formId,
          answersJson: r.answersJson,
          submittedAt: r.submittedAt,
        })),
      }));

      const buffer = await buildUepgExcelWorkbookBuffer(project.name, participantsData, {
        includeParticipantName: !isBlindedUser,
        forms: (project.forms || []).map((f) => ({
          id: f.id,
          title: f.title,
          questionsJson: f.questionsJson,
        })),
      });

      const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute(
        'download',
        `planilha_modelo_uepg_${project.name.toLowerCase().replace(/[^a-z0-9]/g, '_')}_${new Date().toISOString().slice(0, 10)}.xlsx`
      );
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Erro ao gerar planilha Excel:', err);
      alert('Não foi possível gerar a planilha Excel (.xlsx). Tente novamente.');
    }
  };

  // Exportação Clínica em CSV (6 seções: Geral, SGU, WID, SD VAS, IG VAS, EEO)
  const exportToCSV = () => {
    if (!project) return;
    const participantsData = project.participants.map((p) => ({
      researchCode: p.researchCode,
      fullName: !isBlindedUser ? p.patient.fullName : null,
      biologicalSex: p.patient.biologicalSex,
      dateOfBirth: p.patient.dateOfBirth,
      status: p.status,
      group: p.group,
      sessions: p.sessions?.map((s) => ({
        sessionNumber: s.sessionNumber,
        sessionDate: s.sessionDate,
        shadeRight: s.shadeRight,
        shadeLeft: s.shadeLeft,
        painScore0h: s.painScore0h,
        painScore1h: s.painScore1h,
        painScore24h: s.painScore24h,
        painScore48h: s.painScore48h,
        gingivalIrritation: s.gingivalIrritation,
        adverseEvents: s.adverseEvents,
        notes: s.notes,
      })),
      responses: p.responses?.map((r) => ({
        id: r.id,
        formId: r.formId,
        answersJson: r.answersJson,
        submittedAt: r.submittedAt,
      })),
    }));

    const csvContent = buildUepgTemplateCSV(project.name, participantsData, {
      includeParticipantName: !isBlindedUser,
      forms: (project.forms || []).map((f) => ({
        id: f.id,
        title: f.title,
        questionsJson: f.questionsJson,
      })),
    });

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute(
      'download',
      `planilha_modelo_uepg_${project.name.toLowerCase().replace(/[^a-z0-9]/g, '_')}_${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Exportação Cadastral Separada: Restrita para fins administrativos/auditoria
  const exportCadastralToCSV = () => {
    if (!project) return;
    const headers = [
      'Codigo_Pesquisa',
      'Nome_Completo',
      'CPF',
      'Sexo',
      'Data_Nascimento',
      'WhatsApp',
      'Status_Triagem',
      'Grupo_Alocado',
    ];

    const rows = project.participants.map((p) => [
      p.researchCode,
      `"${p.patient.fullName}"`,
      `"${p.patient.cpf}"`,
      p.patient.biologicalSex,
      p.patient.dateOfBirth ? new Date(p.patient.dateOfBirth).toLocaleDateString('pt-BR') : '',
      `"${p.patient.phoneWhatsApp}"`,
      p.status,
      `"${p.group || 'Nao Alocado'}"`,
    ]);

    const csvContent = '\uFEFF' + [headers.join(';'), ...rows.map((r) => r.join(';'))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute(
      'download',
      `pesquisa_${project.name.toLowerCase().replace(/[^a-z0-9]/g, '_')}_cadastro_identificado.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Exportação Específica por Questionário (Pronto para SPSS / R / Jamovi - Desidentificado)
  const exportFormToCSV = (formId: string) => {
    if (!project) return;
    const targetForm = project.forms.find((f) => f.id === formId);
    if (!targetForm) {
      alert('Formulário não encontrado para exportação.');
      return;
    }

    let parsedQuestions: any[] = [];
    try {
      parsedQuestions = JSON.parse(targetForm.questionsJson || '[]');
    } catch {
      parsedQuestions = [];
    }

    // Filtrar questões que possuem respostas (ignorar instruções puras)
    const evaluableQuestions = parsedQuestions.filter((q) => q.type !== 'instruction');

    // Montar cabeçalhos desidentificados
    const headers = [
      'Codigo_Pesquisa',
      'Grupo_Alocado',
      'Status_Formulario',
      'Data_Submissao',
      ...evaluableQuestions.map((q, idx) => {
        const cleanTitle = (q.label || q.title || `Q${idx + 1}`)
          .replace(/[;\n\r"]/g, ' ')
          .trim()
          .slice(0, 35);
        return `Q${idx + 1}_${cleanTitle}`;
      }),
      'Escore_Total_Numerico',
    ];

    const rows = project.participants.map((p) => {
      const resp = p.responses?.find((r) => r.formId === formId);
      let answers: Record<string, any> = {};
      if (resp) {
        try {
          answers = JSON.parse(resp.answersJson || '{}');
        } catch {
          answers = {};
        }
      }

      let totalScore = 0;
      let hasScoredItems = false;

      const questionCols = evaluableQuestions.map((q) => {
        if (!resp) return '';
        const val = answers[q.id];
        if (val === undefined || val === null || val === '') return '';

        // Tentar extrair pontuação numérica para Likert / VAS / Números
        if (q.type === 'vas') {
          const numVal = parseFloat(val);
          if (!isNaN(numVal)) {
            totalScore += numVal;
            hasScoredItems = true;
          }
          return numVal.toFixed(1);
        }

        if (typeof val === 'string') {
          // Detectar padrão "Nunca (0)", "Sempre (4)", "(1)", etc.
          const match = val.match(/\((\d+)\)/);
          if (match) {
            totalScore += parseInt(match[1], 10);
            hasScoredItems = true;
          }
        } else if (typeof val === 'number') {
          totalScore += val;
          hasScoredItems = true;
        }

        return `"${String(val).replace(/"/g, '""')}"`;
      });

      return [
        p.researchCode,
        `"${p.group || 'Nao Alocado'}"`,
        resp ? 'CONCLUIDO' : 'PENDENTE',
        resp?.submittedAt ? new Date(resp.submittedAt).toLocaleString('pt-BR') : '',
        ...questionCols,
        resp && hasScoredItems ? totalScore.toFixed(1) : '',
      ];
    });

    const csvContent = '\uFEFF' + [headers.join(';'), ...rows.map((r) => r.join(';'))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute(
      'download',
      `questionario_${targetForm.title.toLowerCase().replace(/[^a-z0-9]/g, '_')}_desidentificado.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Exportação da Trilha de Auditoria Regulatória (GCP / ICH E6 / 21 CFR Part 11) - Exclusivo Coordenador e Administrador
  const exportAuditLogsToCSV = () => {
    if (!isAdmin) {
      alert('Acesso restrito: Apenas o Coordenador do estudo ou Administrador pode exportar a trilha de auditoria.');
      return;
    }

    if (!project || !project.auditLogs || project.auditLogs.length === 0) {
      alert('Nenhum registro de auditoria disponível para exportação.');
      return;
    }

    const headers = [
      'Data_Hora_UTC',
      'Data_Hora_Local',
      'Acao',
      'Tipo_Entidade',
      'ID_Entidade',
      'Pesquisador',
      'Email_Pesquisador',
      'Campo_Alterado',
      'Valor_Anterior',
      'Valor_Novo',
      'Justificativa_Clinica',
      'Endereco_IP',
      'Dispositivo_UserAgent',
    ];

    const rows = project.auditLogs.map((log) => [
      `"${log.createdAt}"`,
      `"${new Date(log.createdAt).toLocaleString('pt-BR')}"`,
      `"${log.action}"`,
      `"${log.entityType}"`,
      `"${log.entityId}"`,
      `"${(log.changedBy || '').replace(/"/g, '""')}"`,
      `"${(log.userEmail || '').replace(/"/g, '""')}"`,
      `"${(log.fieldName || '').replace(/"/g, '""')}"`,
      `"${(log.oldValue || '').replace(/"/g, '""')}"`,
      `"${(log.newValue || '').replace(/"/g, '""')}"`,
      `"${(log.reason || '').replace(/"/g, '""')}"`,
      `"${log.ipAddress || ''}"`,
      `"${(log.userAgent || '').replace(/"/g, '""')}"`,
    ]);

    const csvContent = '\uFEFF' + [headers.join(';'), ...rows.map((r) => r.join(';'))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute(
      'download',
      `auditoria_gcp_${project.name.toLowerCase().replace(/[^a-z0-9]/g, '_')}_${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Exportação Numérica Padrão SPSS / R / Jamovi (.CSV)
  const exportNumericCSV = () => {
    if (!project) return;
    const participantsData = project.participants.map((p) => ({
      researchCode: p.researchCode,
      biologicalSex: p.patient.biologicalSex,
      dateOfBirth: p.patient.dateOfBirth,
      status: p.status,
      group: p.group,
      sessions: p.sessions?.map((s) => ({
        sessionNumber: s.sessionNumber,
        shadeRight: s.shadeRight,
        shadeLeft: s.shadeLeft,
        painScore0h: s.painScore0h,
        painScore1h: s.painScore1h,
        painScore24h: s.painScore24h,
        painScore48h: s.painScore48h,
        adverseEvents: s.adverseEvents,
        notes: s.notes,
      })),
    }));

    const csvContent = buildNumericCSVContent(project.name, participantsData);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', 'uepg_ensaio_clinico_numerico.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Download do Dicionário de Variáveis (Codebook .MD)
  const downloadCodebook = () => {
    if (!project) return;
    const content = generateCodebookMarkdown(project.name);
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', 'codebook_dicionario_variaveis.md');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Download do Dicionário de Variáveis em Texto Puro (Codebook .TXT)
  const downloadCodebookTxt = () => {
    if (!project) return;
    const content = generateCodebookText(project.name);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', 'codebook_dicionario_variaveis.txt');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Download do Script de Análise Estatística em R
  const downloadRScript = () => {
    if (!project) return;
    const content = generateRAnalysisScript(project.name);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', 'analise_uepg.R');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Download da Syntax de Análise no IBM SPSS
  const downloadSPSSScript = () => {
    if (!project) return;
    const content = generateSPSSSyntaxScript(project.name);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', 'analise_uepg.sps');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Download dos Dados Formatados para GraphPad Prism (.TXT)
  const downloadGraphPadData = () => {
    if (!project) return;
    const participantsData = project.participants.map((p) => ({
      researchCode: p.researchCode,
      biologicalSex: p.patient.biologicalSex,
      dateOfBirth: p.patient.dateOfBirth,
      status: p.status,
      group: p.group,
      sessions: p.sessions?.map((s) => ({
        sessionNumber: s.sessionNumber,
        shadeRight: s.shadeRight,
        shadeLeft: s.shadeLeft,
        painScore0h: s.painScore0h,
        painScore1h: s.painScore1h,
        painScore24h: s.painScore24h,
        painScore48h: s.painScore48h,
        adverseEvents: s.adverseEvents,
        notes: s.notes,
      })),
    }));

    const content = generateGraphPadPrismFormat(project.name, participantsData);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', 'dados_graphpad_prism.txt');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const getPatientUrl = (code: string) => {
    const origin = typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '';
    return `${origin}/paciente?code=${code}`;
  };

  const openWhatsApp = (phone: string, code: string) => {
    const cleanPhone = phone.replace(/\D/g, '');
    const fullPhone = cleanPhone.startsWith('55') ? cleanPhone : `55${cleanPhone}`;
    const link = getPatientUrl(code);
    const text = encodeURIComponent(
      `Olá! Aqui é da equipe de pesquisa da UEPG. Segue seu link seguro para preenchimento de diário e questionários (Código: ${code}): ${link}`
    );
    window.open(`https://wa.me/${fullPhone}?text=${text}`, '_blank');
  };

  const openWhatsAppReminder = (phone: string, code: string, formTitle: string, patientName?: string) => {
    const cleanPhone = phone.replace(/\D/g, '');
    const fullPhone = cleanPhone.startsWith('55') ? cleanPhone : `55${cleanPhone}`;
    const firstName = patientName ? patientName.split(' ')[0] : '';
    const greeting = firstName ? `Olá, ${firstName}!` : 'Olá!';
    const link = getPatientUrl(code);
    const text = encodeURIComponent(
      `${greeting} Aqui é da equipe de pesquisa clínica da UEPG. Notamos que o questionário "${formTitle}" da sua pesquisa ainda não foi preenchido. Segue seu link seguro para responder pelo celular: ${link}\n\nLeva poucos minutos e é fundamental para o estudo. Muito obrigado!`
    );
    window.open(`https://wa.me/${fullPhone}?text=${text}`, '_blank');
  };

  const openWhatsAppAppointment = (
    phone: string,
    code: string,
    patientName: string,
    sessionTitle: string,
    windowStart: Date,
    windowEnd: Date
  ) => {
    const cleanPhone = phone.replace(/\D/g, '');
    const fullPhone = cleanPhone.startsWith('55') ? cleanPhone : `55${cleanPhone}`;
    const firstName = patientName.split(' ')[0] || patientName;
    const startStr = windowStart.toLocaleDateString('pt-BR');
    const endStr = windowEnd.toLocaleDateString('pt-BR');
    const text = encodeURIComponent(
      `Olá, ${firstName}! Aqui é da equipe da pesquisa clínica da UEPG.\n\n` +
      `Gostaríamos de confirmar o agendamento da sua próxima consulta: *${sessionTitle}* (Código: ${code}).\n\n` +
      `*Período ideal pelo protocolo da pesquisa:* entre *${startStr}* e *${endStr}*.\n\n` +
      `Por favor, nos responda informando o melhor dia e horário para seu comparecimento à clínica odontológica. Muito obrigado!`
    );
    window.open(`https://wa.me/${fullPhone}?text=${text}`, '_blank');
  };

  if (loading && !project) {
    return (
      <div className="flex-1 bg-slate-50 flex flex-col items-center justify-center p-6 text-center">
        <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 mx-auto flex items-center justify-center mb-4">
          <RefreshCw className="w-6 h-6 animate-spin text-blue-600" />
        </div>
        <h3 className="text-base font-bold text-slate-800">Carregando dados da pesquisa clínica...</h3>
        <p className="text-xs text-slate-400 mt-1 max-w-xs mx-auto">
          Conectando com segurança ao banco de dados clínico da UEPG.
        </p>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="flex-1 bg-slate-50 flex flex-col items-center justify-center p-6 text-center">
        <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 mx-auto flex items-center justify-center mb-4">
          <AlertTriangle className="w-6 h-6 text-amber-600" />
        </div>
        <h2 className="text-lg font-bold text-slate-900 mb-1">
          {loadError || 'Nenhum projeto encontrado.'}
        </h2>
        <p className="text-xs text-slate-500 mb-6 max-w-sm mx-auto">
          Não foi possível carregar os dados deste estudo. Verifique sua conexão ou tente novamente.
        </p>
        <div className="flex justify-center gap-3">
          <button
            onClick={() => loadProject(false)}
            className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-2 shadow-xs"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Tentar novamente</span>
          </button>
          <Link
            href="/"
            className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition flex items-center gap-1.5"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Meus projetos</span>
          </Link>
        </div>
      </div>
    );
  }

  const pendingList = project.participants.filter((p) => p.status === 'PENDING');
  const approvedList = project.participants.filter((p) => p.status === 'APPROVED');
  const excludedList = project.participants.filter((p) => p.status === 'EXCLUDED');

  const participantWindows = approvedList.map((part) => ({
    part,
    windows: calculateSessionWindows(part, studyProtocol),
  }));

  const overdueVisits = participantWindows.filter(
    (pw) => pw.windows.overallAlert === 'OVERDUE'
  );
  const dueNowVisits = participantWindows.filter(
    (pw) => pw.windows.overallAlert === 'DUE_NOW'
  );
  const allCompletedVisits = participantWindows.filter(
    (pw) => pw.windows.overallAlert === 'COMPLETED'
  );
  const upcomingVisits = participantWindows.filter(
    (pw) => pw.windows.overallAlert === 'UPCOMING'
  );

  const filteredApprovedList = approvedList.filter((part) => {
    if (activeSearch.trim()) {
      const q = activeSearch.toLowerCase().trim();
      const matchCode = part.researchCode?.toLowerCase().includes(q);
      const matchName = part.patient?.fullName?.toLowerCase().includes(q);
      const matchPhone = part.patient?.phoneWhatsApp?.toLowerCase().includes(q);
      if (!matchCode && !matchName && !matchPhone) return false;
    }
    if (activeFilter === 'PENDING') {
      const w = calculateSessionWindows(part, studyProtocol);
      return w.overallAlert === 'OVERDUE' || w.overallAlert === 'DUE_NOW';
    }
    if (activeFilter === 'COMPLETED') {
      const w = calculateSessionWindows(part, studyProtocol);
      return w.overallAlert === 'COMPLETED';
    }
    return true;
  });

  return (
    <div className="flex-1 bg-slate-50 font-sans text-slate-800 flex flex-col">
      <div className="flex-1 flex w-full relative">
        {/* SIDEBAR LATERAL PROFISSIONAL COMPARTILHADA */}
        <StudySidebar
          projectId={project.id}
          activeItem={activeTab}
          project={project}
          allProjects={allProjects}
          isAdmin={isAdmin}
          onSelectTab={handleSelectTab}
          onNewPatient={() => setShowNewPatientModal(true)}
          onNewMember={() => {
            setMemberError(null);
            setNewMemberEmail('');
            setShowAddMemberModal(true);
          }}
          onEditProject={openEditProjectModal}
          mobileMenuOpen={mobileMenuOpen}
          setMobileMenuOpen={setMobileMenuOpen}
        />

        {/* ÁREA PRINCIPAL DE CONTEÚDO */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Barra Superior Mobile para Abrir Sidebar */}
          <div className="lg:hidden p-3 bg-white border-b border-slate-200 flex items-center justify-between sticky top-16 z-20 shadow-2xs">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-lg flex items-center space-x-2 transition"
            >
              <Menu className="w-4 h-4" />
              <span>Menu do Estudo</span>
              {(overdueVisits.length > 0 || dueNowVisits.length > 0) && (
                <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
              )}
            </button>

            <span className="text-xs font-bold text-slate-800 truncate max-w-[160px]">
              {project.name}
            </span>

            <button
              onClick={() => setShowNewPatientModal(true)}
              className="p-1.5 bg-blue-600 text-white rounded-lg text-xs font-bold"
              title="Cadastrar paciente"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          {/* Canvas de Conteúdo Principal */}
          <main className="flex-1 w-full px-4 sm:px-6 lg:px-8 xl:px-10 py-6">
            {/* Banner de Erro com Versão em Cache */}
            {loadError && (
              <div className="mb-6 p-4 bg-amber-50 border border-amber-200 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-amber-900 shadow-xs">
                <div className="flex items-center space-x-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>{loadError} Exibindo versão local em cache.</span>
                </div>
                <button
                  onClick={() => loadProject(false)}
                  className="px-3 py-1.5 bg-amber-200 hover:bg-amber-300 font-bold rounded-lg transition shrink-0 cursor-pointer"
                >
                  Tentar Novamente
                </button>
              </div>
            )}

            {/* Cabeçalho Limpo da Seção Atual */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6 pb-4 border-b border-slate-200/80">
              <div>
                <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2.5">
                  {activeTab === 'active' && 'Prontuários & Atendimento Clínico'}
                  {activeTab === 'triage' && 'Triagem & Inclusão de Candidatos'}
                  {activeTab === 'team' && 'Equipe do Projeto de Pesquisa'}
                  {activeTab === 'export' && 'Exportação de Dados'}
                  {activeTab === 'audit' && 'Trilha de Auditoria'}
                  {activeTab === 'settings' && 'Dados & Configurações do Estudo'}

                  <button
                    onClick={() => loadProject(true)}
                    disabled={isRefreshing}
                    title="Recarregar dados"
                    className="p-1 text-slate-400 hover:text-blue-600 rounded-lg hover:bg-slate-100 transition disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-blue-600' : ''}`} />
                  </button>
                </h1>
                <p className="text-xs text-slate-500 mt-1">
                  {activeTab === 'active' && 'Acompanhe as sessões clínicas, janelas regulatórias de retorno e registre atendimentos.'}
                  {activeTab === 'triage' && 'Avalie critérios de inclusão/exclusão e aprove voluntários para o protocolo.'}
                  {activeTab === 'team' && 'Membros do estudo, atribuições clínicas e mascaramento duplo-cego.'}
                  {activeTab === 'export' && 'Estatística descritiva pareada, escala de cor, escores de dor e exportação de matrizes.'}
                  {activeTab === 'audit' && 'Registro imutável de todas as ações e alterações na plataforma.'}
                  {activeTab === 'settings' && 'Ajuste o título, a descrição, hipótese científica e o status de andamento deste projeto.'}
                </p>
              </div>

              {activeTab === 'active' && (
                <div className="flex items-center gap-2">
                  {canManageStudy && (
                    <button
                      type="button"
                      onClick={openTrailEditor}
                      className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 text-xs font-bold rounded-xl shadow-2xs transition flex items-center space-x-1.5 cursor-pointer shrink-0"
                      title="Configurar a trilha de sessões clínicas, consultas, checklists e módulos deste estudo"
                    >
                      <Sliders className="w-3.5 h-3.5 text-blue-600" />
                      <span>Trilha de atendimento</span>
                    </button>
                  )}
                  <button
                    onClick={() => setShowNewPatientModal(true)}
                    className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-xs hover:shadow transition flex items-center space-x-1.5 cursor-pointer shrink-0 self-start sm:self-auto"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Novo paciente</span>
                  </button>
                </div>
              )}
            </div>

        {/* ABA 1: PRONTUÁRIOS & ATENDIMENTO CLÍNICO */}
        {activeTab === 'active' && (
          <div className="space-y-4">
            {/* Aviso Sutil de Mascaramento se Avaliador Cego */}
            {isBlindedUser && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-center space-x-2.5 text-xs text-amber-900 shadow-2xs">
                <Lock className="w-4 h-4 text-amber-700 shrink-0" />
                <span>
                  <strong>Modo avaliador cego ativo ({currentUser?.name || currentUser?.email}):</strong> Os grupos de intervenção (Grupo A vs Grupo B / Intervenção vs Controle) e respostas subjetivas permanecem mascarados conforme diretrizes CONSORT.
                </span>
              </div>
            )}

            {/* Painel de Alertas Vermelhos de Farmacovigilância Pendentes */}
            {!isBlindedUser && Array.isArray((project as any).alerts) && (project as any).alerts.filter((a: any) => a.status === 'PENDING').length > 0 && (
              <div className="p-4 bg-red-50 border-2 border-red-300 rounded-2xl space-y-2.5 shadow-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-red-900 font-extrabold text-xs uppercase tracking-wider">
                    <AlertTriangle className="w-4 h-4 text-red-600 animate-pulse shrink-0" />
                    <span>
                      Alertas Clínicos de Farmacovigilância Pendentes ({(project as any).alerts.filter((a: any) => a.status === 'PENDING').length})
                    </span>
                  </div>
                  <span className="text-[10px] font-bold text-red-700 bg-red-100 px-2 py-0.5 rounded-full">
                    Ação prioritária GCP
                  </span>
                </div>
                <div className="space-y-2">
                  {(project as any).alerts
                    .filter((a: any) => a.status === 'PENDING')
                    .slice(0, 5)
                    .map((al: any) => {
                      const rawPhone = (al.participant?.patient?.phoneWhatsApp || '').replace(/\D/g, '');
                      const waPhone = rawPhone ? (rawPhone.startsWith('55') ? rawPhone : `55${rawPhone}`) : '';
                      return (
                        <div
                          key={al.id}
                          className="p-3 bg-white border border-red-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
                        >
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="px-2 py-0.5 bg-red-600 text-white font-mono font-bold text-[10px] rounded">
                                {al.participant?.researchCode || 'VOLUNTÁRIO'}
                              </span>
                              <strong className="text-slate-900">
                                {al.participant?.patient?.fullName || 'Participante'}
                              </strong>
                              <span className="text-[10px] text-slate-400">
                                {al.createdAt ? new Date(al.createdAt).toLocaleString('pt-BR') : ''}
                              </span>
                            </div>
                            <p className="text-slate-700 text-[11px] leading-snug">{al.description}</p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {waPhone && (
                              <a
                                href={`https://wa.me/${waPhone}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-lg font-bold text-[11px] transition"
                              >
                                WhatsApp
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => handleResolveClinicalAlert(al.id)}
                              className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg font-bold text-[11px] transition cursor-pointer"
                            >
                              Resolver alerta
                            </button>
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

            {/* Alerta de Retornos que Demandam Ação */}
            {(overdueVisits.length > 0 || dueNowVisits.length > 0) && (
              <div className="p-3 bg-amber-50/80 border border-amber-200/80 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs shadow-xs">
                <div className="flex items-center space-x-2.5">
                  <div className="w-7 h-7 rounded-lg bg-amber-100 flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                  </div>
                  <span className="text-amber-900 leading-snug">
                    <strong className="font-semibold">Atenção à janela clínica:</strong>{' '}
                    {overdueVisits.length > 0 && `${overdueVisits.length} consulta(s) com prazo estourado.`}{' '}
                    {dueNowVisits.length > 0 && `${dueNowVisits.length} consulta(s) dentro da janela regulatória de retorno.`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveFilter(activeFilter === 'PENDING' ? 'ALL' : 'PENDING')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition shrink-0 ${
                    activeFilter === 'PENDING'
                      ? 'bg-amber-600 hover:bg-amber-700 text-white shadow-2xs'
                      : 'bg-white hover:bg-amber-100/60 text-amber-900 border border-amber-300/80 shadow-2xs'
                  }`}
                >
                  {activeFilter === 'PENDING' ? 'Mostrar todos os participantes' : 'Filtrar apenas retornos pendentes'}
                </button>
              </div>
            )}

            {/* Lista Principal de Prontuários no Formato Tabela Padronizada */}
            <div className="bg-white rounded-xl shadow-xs border border-slate-200 overflow-hidden flex flex-col">
              {/* Barra Superior de Filtros e Busca Rápida (Segmented Control + Busca) */}
              <div className="p-3.5 border-b border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="bg-slate-200/70 p-1 rounded-xl flex items-center gap-1">
                    <button
                      onClick={() => setActiveFilter('ALL')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                        activeFilter === 'ALL'
                          ? 'bg-white text-slate-900 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Todos ({approvedList.length})
                    </button>
                    <button
                      onClick={() => setActiveFilter('PENDING')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
                        activeFilter === 'PENDING'
                          ? 'bg-amber-500 text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <span>Retornos pendentes</span>
                      <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                        activeFilter === 'PENDING' ? 'bg-amber-700 text-white' : 'bg-slate-300 text-slate-700'
                      }`}>
                        {overdueVisits.length + dueNowVisits.length}
                      </span>
                    </button>
                    <button
                      onClick={() => setActiveFilter('COMPLETED')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
                        activeFilter === 'COMPLETED'
                          ? 'bg-emerald-600 text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <span>Concluídos</span>
                      <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                        activeFilter === 'COMPLETED' ? 'bg-emerald-800 text-white' : 'bg-slate-300 text-slate-700'
                      }`}>
                        {allCompletedVisits.length}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Caixa de Busca */}
                <div className="relative min-w-[220px] sm:max-w-xs w-full">
                  <input
                    type="text"
                    placeholder="Buscar código, nome ou WhatsApp..."
                    value={activeSearch}
                    onChange={(e) => setActiveSearch(e.target.value)}
                    className="w-full pl-8 pr-7 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition shadow-2xs"
                  />
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                  {activeSearch && (
                    <button
                      onClick={() => setActiveSearch('')}
                      className="absolute right-2 top-1.5 w-5 h-5 flex items-center justify-center text-slate-400 hover:text-slate-600 text-xs rounded-full hover:bg-slate-100"
                    >
                      ×
                    </button>
                  )}
                </div>
              </div>

              {/* Tabela ou Estado Vazio */}
              {approvedList.length === 0 ? (
                <div className="p-12 text-center text-slate-400 text-sm">
                  <ClipboardList className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="font-semibold text-slate-600">Nenhum participante ativo ainda.</p>
                  <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                    Acesse a aba <strong>Triagem e critérios</strong> para avaliar candidatos e aprovar participantes no estudo.
                  </p>
                  {pendingList.length > 0 && (
                    <button
                      onClick={() => handleSelectTab('triage')}
                      className="mt-4 px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition inline-flex items-center space-x-1.5 shadow-xs"
                    >
                      <ClipboardList className="w-3.5 h-3.5" />
                      <span>Acessar fila de triagem ({pendingList.length} aguardando)</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="overflow-x-auto min-h-[320px]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-bold uppercase tracking-wider text-slate-500 h-11">
                        <th className="py-2.5 px-3 min-w-[190px]">Participante</th>
                        <th className="py-2.5 px-2 min-w-[110px]">Grupo</th>
                        <th className="py-2.5 px-2 min-w-[80px]">Sessões</th>
                        <th className="py-2.5 px-2 min-w-[130px]">Status da janela</th>
                        <th className="py-2.5 px-3 text-right min-w-[240px]">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredApprovedList.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-8 text-center text-slate-400 text-xs">
                            Nenhum participante encontrado com os filtros atuais.
                          </td>
                        </tr>
                      ) : (
                        filteredApprovedList.map((part) => {
                          const sessionCount = part.sessions?.length || 0;
                          const windows = calculateSessionWindows(part, studyProtocol);
                          const next = windows.nextStatus;

                          return (
                            <tr key={part.id} className="hover:bg-slate-50/80 transition-colors h-[68px]">
                              {/* 1. Identificação do Participante */}
                              <td className="py-2.5 px-3 align-middle">
                                <div className="flex items-center space-x-3">
                                  {/* Avatar com Iniciais */}
                                  <div
                                    onClick={() => openPatientDossier(part)}
                                    className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white font-bold text-xs flex items-center justify-center shrink-0 shadow-2xs cursor-pointer select-none tracking-tight hover:opacity-90 transition"
                                    title="Abrir prontuário clínico"
                                  >
                                    {(part.patient?.fullName || 'P')
                                      .split(' ')
                                      .filter(Boolean)
                                      .slice(0, 2)
                                      .map((n: string) => n[0].toUpperCase())
                                      .join('') || 'P'}
                                  </div>

                                  <div className="min-w-0">
                                    <div className="flex items-center space-x-2">
                                      <button
                                        type="button"
                                        onClick={() => openPatientDossier(part)}
                                        className="font-bold text-slate-900 hover:text-blue-600 text-xs truncate max-w-[160px] text-left transition cursor-pointer"
                                        title={`Abrir prontuário de ${part.patient.fullName}`}
                                      >
                                        {part.patient.fullName}
                                      </button>
                                      <span
                                        className="px-1.5 py-0.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-mono font-bold rounded border border-slate-200 transition cursor-pointer shrink-0"
                                        onClick={() => openPatientDossier(part)}
                                        title="Código único regulatório do participante"
                                      >
                                        {part.researchCode}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => handleOpenEditPatient(part)}
                                        className="p-1 text-slate-400 hover:text-blue-600 rounded-md hover:bg-slate-100 transition shrink-0"
                                        title="Editar dados cadastrais"
                                      >
                                        <Edit className="w-3 h-3" />
                                      </button>
                                    </div>
                                    <div className="text-[11px] text-slate-500 mt-0.5 flex items-center space-x-1.5">
                                      {part.patient.biologicalSex && (
                                        <>
                                          <span>{part.patient.biologicalSex}</span>
                                          <span className="text-slate-300">•</span>
                                        </>
                                      )}
                                      <span className="font-mono text-slate-600">
                                        {formatPhoneDisplay(part.patient.phoneWhatsApp)}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              </td>

                              {/* 2. Grupo de Alocação */}
                              <td className="py-2.5 px-2 align-middle">
                                {isBlindedUser ? (
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-500 text-[11px] font-medium border border-slate-200">
                                    <Lock className="w-3 h-3 text-slate-400" />
                                    <span>Mascarado</span>
                                  </span>
                                ) : part.group && part.group.includes('Direito:') ? (
                                  <div className="flex flex-col gap-1 text-[10px] font-semibold leading-tight text-left">
                                    <span className="text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md border border-blue-200 truncate max-w-[150px]">
                                      {part.group.split('|')[0]?.trim()}
                                    </span>
                                    <span className="text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200 truncate max-w-[150px]">
                                      {part.group.split('|')[1]?.trim()}
                                    </span>
                                  </div>
                                ) : part.group ? (
                                  <div className="inline-flex items-center gap-1.5">
                                    <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 text-[11px] font-bold border border-blue-200">
                                      {part.group}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => handleOpenAllocation(part)}
                                      className="p-1 text-slate-400 hover:text-blue-600 rounded-md hover:bg-slate-100 transition shrink-0"
                                      title="Alterar alocação de grupo"
                                    >
                                      <Edit className="w-3 h-3" />
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenAllocation(part)}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 text-[11px] font-semibold border border-amber-200 transition cursor-pointer"
                                    title="Alocar participante a um grupo de intervenção ou controle"
                                  >
                                    <Shuffle className="w-3 h-3 text-amber-600" />
                                    <span>Alocar grupo</span>
                                  </button>
                                )}
                              </td>

                              {/* 3. Indicadores de Sessões Clínicas */}
                              <td className="py-2.5 px-2 align-middle">
                                <div className="inline-flex items-center gap-1.5 p-1 bg-slate-100/70 rounded-xl border border-slate-200/80">
                                  {studyProtocol.sessions.map((sess) => {
                                    const num = sess.sessionNumber;
                                    const done = part.sessions?.some((s) => s.sessionNumber === num);
                                    const isCurrent = next && next.sessionNumber === num;
                                    return (
                                      <button
                                        key={num}
                                        type="button"
                                        onClick={() => openSessionEditor(part, num)}
                                        className={`w-7 h-7 rounded-lg text-[10px] font-mono font-bold transition-all inline-flex items-center justify-center shrink-0 cursor-pointer ${
                                          done
                                            ? 'bg-emerald-600 text-white shadow-2xs hover:bg-emerald-700'
                                            : isCurrent
                                            ? 'bg-blue-600 text-white shadow-2xs ring-2 ring-blue-500/30'
                                            : 'bg-white text-slate-400 border border-slate-200 hover:border-slate-300 hover:text-slate-600'
                                        }`}
                                        title={`${sess.name} (${sess.durationMinutes} min) - ${
                                          done ? 'Realizada (clique para ver/editar)' : isCurrent ? 'Sessão Atual / Próxima' : 'Pendente'
                                        }`}
                                      >
                                        {done ? (
                                          <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                                        ) : (
                                          <span>S{num}</span>
                                        )}
                                      </button>
                                    );
                                  })}
                                </div>
                              </td>

                              {/* 4. Status da Janela de Retorno */}
                              <td className="py-2.5 px-2 align-middle">
                                {windows.overallAlert === 'OVERDUE' && next && (
                                  <span className="h-8 px-2.5 bg-red-50 text-red-700 border border-red-200 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap">
                                    <AlertCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                                    <span>{next.config.shortName} atrasada (+{next.daysDiff}d)</span>
                                  </span>
                                )}
                                {windows.overallAlert === 'DUE_NOW' && next && (
                                  <span className="h-8 px-2.5 bg-amber-50 text-amber-800 border border-amber-200 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap">
                                    <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                    <span>{next.config.shortName} na janela ({next.daysDiff}d)</span>
                                  </span>
                                )}
                                {windows.overallAlert === 'UPCOMING' && next && (
                                  <span className="h-8 px-2.5 bg-blue-50 text-blue-700 border border-blue-200 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap">
                                    <Calendar className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                                    <span>{next.config.shortName} em {next.daysDiff}d</span>
                                  </span>
                                )}
                                {windows.overallAlert === 'COMPLETED' && (
                                  <span className="h-8 px-2.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap">
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                    <span>{studyProtocol.sessions.length}/{studyProtocol.sessions.length} Concluído</span>
                                  </span>
                                )}
                                {windows.overallAlert === 'WAITING_S1' && (
                                  <span className="h-8 px-2.5 bg-slate-100 text-slate-600 border border-slate-200 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap">
                                    <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                    <span>Aguardando S1</span>
                                  </span>
                                )}
                              </td>

                              {/* 5. Ações Clínicas Padronizadas & Alinhadas */}
                              <td className="py-2.5 px-3 align-middle text-right">
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  {/* Botão Primário: Iniciar/Registrar Atendimento ou Status de Concluído */}
                                  {windows.allCompleted ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setTimelineParticipant(part);
                                        setShowTimelineModal(true);
                                      }}
                                      className="h-8.5 px-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-bold transition inline-flex items-center justify-center gap-1.5 whitespace-nowrap shadow-2xs shrink-0 cursor-pointer"
                                      title="Ver histórico completo das sessões clínicas concluídas"
                                    >
                                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                      <span>Concluído ({studyProtocol.sessions.length}/{studyProtocol.sessions.length})</span>
                                    </button>
                                  ) : next ? (
                                    <button
                                      type="button"
                                      onClick={() => openSessionEditor(part, next.sessionNumber)}
                                      className="h-8.5 px-3.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition inline-flex items-center justify-center gap-1.5 shadow-2xs whitespace-nowrap shrink-0 cursor-pointer"
                                      title={`Iniciar atendimento clínico de ${next.config.name}`}
                                    >
                                      <Play className="w-3 h-3 fill-current" />
                                      <span>Atendimento ({next.config.shortName})</span>
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => openSessionEditor(part, 1)}
                                      className="h-8.5 px-3.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition inline-flex items-center justify-center gap-1.5 shadow-2xs whitespace-nowrap shrink-0 cursor-pointer"
                                      title="Iniciar primeiro atendimento clínico (S1)"
                                    >
                                      <Play className="w-3 h-3 fill-current" />
                                      <span>Atendimento</span>
                                    </button>
                                  )}

                                  {/* Prontuário do Participante */}
                                  <button
                                    type="button"
                                    onClick={() => openPatientDossier(part)}
                                    className="h-8.5 px-3 bg-white hover:bg-slate-50 text-slate-700 hover:text-blue-600 border border-slate-200 hover:border-blue-200 rounded-xl text-xs font-bold transition inline-flex items-center justify-center gap-1.5 shadow-2xs shrink-0 cursor-pointer"
                                    title="Abrir prontuário do participante (cadastro, linha do tempo, questionários e galeria)"
                                  >
                                    <FileSpreadsheet className="w-3.5 h-3.5 text-blue-600" />
                                    <span>Prontuário</span>
                                  </button>

                                  {/* Resultados das Escalas & Questionários */}
                                  <button
                                    type="button"
                                    onClick={() => handleOpenResponses(part)}
                                    className="h-8.5 w-8.5 bg-white hover:bg-indigo-50 text-slate-600 hover:text-indigo-600 border border-slate-200 hover:border-indigo-200 rounded-xl transition inline-flex items-center justify-center shadow-2xs shrink-0 cursor-pointer"
                                    title="Ver respostas de escalas clínicas, diários e questionários"
                                  >
                                    <BarChart3 className="w-3.5 h-3.5 text-indigo-600" />
                                  </button>

                                  {/* WhatsApp / Agendamento */}
                                  {next && (windows.overallAlert === 'OVERDUE' || windows.overallAlert === 'DUE_NOW') ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openWhatsAppAppointment(
                                          part.patient.phoneWhatsApp,
                                          part.researchCode,
                                          part.patient.fullName,
                                          next.config.name,
                                          next.windowStart,
                                          next.windowEnd
                                        )
                                      }
                                      className="h-8.5 px-2.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-bold transition inline-flex items-center justify-center gap-1 shadow-2xs shrink-0 cursor-pointer"
                                      title={`Agendar retorno ${next.config.name} no WhatsApp`}
                                    >
                                      <MessageSquare className="w-3.5 h-3.5" />
                                      <span>Agendar</span>
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => openWhatsApp(part.patient.phoneWhatsApp, part.researchCode)}
                                      className="h-8.5 w-8.5 bg-white hover:bg-emerald-50 text-slate-600 hover:text-emerald-600 border border-slate-200 hover:border-emerald-200 rounded-xl transition inline-flex items-center justify-center shadow-2xs shrink-0 cursor-pointer"
                                      title="Conversar no WhatsApp com o participante"
                                    >
                                      <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
                                    </button>
                                  )}

                                  {/* Menu Dropdown de Mais Opções */}
                                  <div className="relative row-actions-dropdown">
                                    <button
                                      type="button"
                                      onClick={() => setActiveRowMenu(activeRowMenu === part.id ? null : part.id)}
                                      className={`h-8.5 w-8.5 rounded-xl border transition inline-flex items-center justify-center shadow-2xs shrink-0 cursor-pointer ${
                                        activeRowMenu === part.id
                                          ? 'bg-slate-200 text-slate-800 border-slate-300'
                                          : 'bg-white hover:bg-slate-100 text-slate-600 border border-slate-200'
                                      }`}
                                      title="Mais opções do participante"
                                    >
                                      <MoreHorizontal className="w-4 h-4" />
                                    </button>

                                    {activeRowMenu === part.id && (
                                      <div className="absolute right-0 top-full mt-1.5 w-52 bg-white rounded-xl shadow-xl border border-slate-200 py-1.5 z-40 text-xs text-left animate-in fade-in zoom-in-95 duration-100">
                                        <div className="px-3 py-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100">
                                          Mais opções
                                        </div>

                                        {/* eCRF */}
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setActiveRowMenu(null);
                                            handleOpenResponses(part, 'forms');
                                          }}
                                          className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center justify-between text-slate-700 transition cursor-pointer"
                                        >
                                          <span className="flex items-center gap-2">
                                            <FileText className="w-3.5 h-3.5 text-blue-600" />
                                            <span>Questionários (eCRF)</span>
                                          </span>
                                          <span
                                            className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                                              (part.responses?.length || 0) > 0
                                                ? 'bg-blue-100 text-blue-700'
                                                : 'bg-slate-100 text-slate-500'
                                            }`}
                                          >
                                            {part.responses?.length || 0}
                                          </span>
                                        </button>

                                        {/* Portal do Paciente */}
                                        <a
                                          href={`/paciente?code=${part.researchCode}&projectId=${project.id}`}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          onClick={() => setActiveRowMenu(null)}
                                          className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700 transition"
                                        >
                                          <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
                                          <span>Portal do paciente</span>
                                        </a>

                                        {/* TCLE Oficial PDF */}
                                        <Link
                                          href={`/tcle/${part.id}/pdf`}
                                          target="_blank"
                                          onClick={() => setActiveRowMenu(null)}
                                          className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700 transition"
                                        >
                                          <FileSpreadsheet className="w-3.5 h-3.5 text-slate-500" />
                                          <span>Baixar TCLE (PDF)</span>
                                        </Link>

                                        {/* Linha do Tempo */}
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setActiveRowMenu(null);
                                            setTimelineParticipant(part);
                                            setShowTimelineModal(true);
                                          }}
                                          className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center justify-between text-slate-700 transition cursor-pointer"
                                        >
                                          <span className="flex items-center gap-2">
                                            <Clock className="w-3.5 h-3.5 text-slate-500" />
                                            <span>Linha do tempo</span>
                                          </span>
                                          <span className="text-[10px] text-slate-400 font-mono">
                                            {sessionCount}/4
                                          </span>
                                        </button>

                                        {/* Editar Dados & Desistência CONSORT */}
                                        <div className="border-t border-slate-100 mt-1 pt-1 space-y-0.5">
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setActiveRowMenu(null);
                                              handleOpenEditPatient(part);
                                            }}
                                            className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700 transition cursor-pointer"
                                          >
                                            <Edit className="w-3.5 h-3.5 text-slate-500" />
                                            <span>Editar cadastro</span>
                                          </button>
                                          {!isBlindedUser && (
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setActiveRowMenu(null);
                                                handleOpenReject(part);
                                              }}
                                              className="w-full px-3 py-2 text-left hover:bg-red-50 flex items-center gap-2 text-red-700 transition cursor-pointer"
                                            >
                                              <X className="w-3.5 h-3.5 text-red-600" />
                                              <span>Desistência / Exclusão (CONSORT)</span>
                                            </button>
                                          )}
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ABA 2: TRIAGEM & CRITÉRIOS CLÍNICOS */}
        {activeTab === 'triage' && (
          <div className="space-y-6">
            {/* Banner de Contexto de Triagem */}
            <div className="bg-gradient-to-r from-slate-50 to-indigo-50/50 border border-slate-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex items-start space-x-3.5">
                <ClipboardList className="w-5 h-5 text-indigo-700 mt-0.5 shrink-0" />
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Triagem de candidatos e validação de critérios clínicos
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Admissão de voluntários e verificação dos critérios de inclusão/exclusão. A inclusão no estudo exige o preenchimento obrigatório da <strong>ficha clínica e anamnese</strong> e a assinatura do <strong>TCLE digital</strong>.
                  </p>
                </div>
              </div>

              <button
                onClick={() => setShowNewPatientModal(true)}
                className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-xs transition flex items-center space-x-1.5 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Cadastrar candidato</span>
              </button>
            </div>

            {/* Métricas de Triagem */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white rounded-2xl shadow-xs border border-slate-200 p-5 flex items-center">
                <div className="p-3 rounded-xl bg-slate-100 text-slate-700">
                  <Users className="w-5 h-5" />
                </div>
                <div className="ml-3.5">
                  <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Total de inscritos</p>
                  <p className="text-2xl font-black text-slate-900">{project.participants.length}</p>
                </div>
              </div>

              <div className="bg-white rounded-2xl shadow-xs border border-slate-200 p-5 flex items-center">
                <div className="p-3 rounded-xl bg-amber-50 text-amber-700">
                  <Clock className="w-5 h-5" />
                </div>
                <div className="ml-3.5">
                  <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Aguardando triagem</p>
                  <p className="text-2xl font-black text-slate-900">{pendingList.length}</p>
                </div>
              </div>

              <div className="bg-white rounded-2xl shadow-xs border border-slate-200 p-5 flex items-center">
                <div className="p-3 rounded-xl bg-emerald-50 text-emerald-700">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div className="ml-3.5">
                  <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Ficha preenchida</p>
                  <p className="text-2xl font-black text-slate-900">{pendingList.filter(p => p.anamnesisDone).length}</p>
                </div>
              </div>

              <div className="bg-white rounded-2xl shadow-xs border border-slate-200 p-5 flex items-center">
                <div className="p-3 rounded-xl bg-red-50 text-red-700">
                  <X className="w-5 h-5" />
                </div>
                <div className="ml-3.5">
                  <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Excluídos na triagem</p>
                  <p className="text-2xl font-black text-slate-900">{excludedList.length}</p>
                </div>
              </div>
            </div>

            {/* Fila de Triagem com Trava de Anamnese Obrigatória */}
            <div className="bg-white rounded-2xl shadow-xs border border-slate-200 overflow-hidden flex flex-col">
              <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/70 flex justify-between items-center">
                <div>
                  <h3 className="text-base font-bold text-slate-800">Fila de triagem e elegibilidade</h3>
                  <p className="text-xs text-slate-500">
                    A inclusão na pesquisa é desbloqueada após a validação clínica dos critérios na ficha do estudo.
                  </p>
                </div>
                <span className="px-2.5 py-1 bg-amber-100 text-amber-800 rounded-full text-xs font-bold">
                  {pendingList.length} aguardando
                </span>
              </div>

              <div className="flex-1">
                {pendingList.length === 0 ? (
                  <div className="p-12 text-center text-slate-400 text-sm">
                    <ClipboardList className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="font-semibold text-slate-600">Nenhum voluntário aguardando triagem neste momento.</p>
                    <p className="text-xs text-slate-400 mt-1">Clique em "Cadastrar candidato" acima para incluir um novo paciente na fila.</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-slate-50 text-slate-600 font-bold uppercase tracking-wider border-b border-slate-200">
                        <tr>
                          <th className="py-2.5 px-4">Candidato</th>
                          <th className="py-2.5 px-3">Contato e triagem</th>
                          <th className="py-2.5 px-3 text-center">Ficha clínica</th>
                          <th className="py-2.5 px-3 text-center">Documentos</th>
                          <th className="py-2.5 px-4 text-right">Elegibilidade</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {pendingList.map((part) => {
                          const isAnamnesisDone = Boolean(part.anamnesisDone);

                          return (
                            <tr key={part.id} className="hover:bg-slate-50/70 transition">
                              {/* Coluna 1: Código & Nome */}
                              <td className="py-2.5 px-4 whitespace-nowrap">
                                <div className="flex items-center space-x-2">
                                  <button
                                    type="button"
                                    onClick={() => openPatientDossier(part)}
                                    className="px-2 py-0.5 bg-slate-900 hover:bg-blue-700 text-white font-mono font-bold text-[11px] rounded shadow-2xs transition cursor-pointer"
                                    title="Abrir prontuário clínico completo"
                                  >
                                    {part.researchCode}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openPatientDossier(part)}
                                    className="font-bold text-slate-900 hover:text-blue-600 text-xs sm:text-sm text-left transition cursor-pointer"
                                    title={`Abrir prontuário / ficha de ${part.patient?.fullName || 'Paciente'}`}
                                  >
                                    {part.patient?.fullName || 'Paciente'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleOpenEditPatient(part)}
                                    className="p-1 text-slate-400 hover:text-blue-600 rounded hover:bg-blue-50 transition"
                                    title="Editar dados cadastrais"
                                  >
                                    <Edit className="w-3 h-3" />
                                  </button>
                                </div>
                              </td>

                              {/* Coluna 2: Contato, Sexo & Queixa */}
                              <td className="py-2.5 px-3">
                                <div className="text-[11px] leading-tight">
                                  <span className="font-semibold text-slate-700">{part.patient?.phoneWhatsApp || 'Sem telefone'}</span>
                                  <span className="text-slate-400"> • {part.patient?.biologicalSex || 'N/I'}</span>
                                  {(() => {
                                    let comp = part.patient?.chiefComplaint;
                                    let aller = part.patient?.allergies;
                                    if (part.anamnesisData) {
                                      try {
                                        const parsed = JSON.parse(part.anamnesisData);
                                        if (parsed.chiefComplaint) comp = parsed.chiefComplaint;
                                        if (parsed.allergies) aller = parsed.allergies;
                                      } catch {}
                                    }
                                    if (!comp && !aller) return null;
                                    return (
                                      <p
                                        className="text-[10px] text-slate-500 truncate max-w-[240px] mt-0.5"
                                        title={`Queixa: ${comp || 'N/I'} | Alergias: ${aller || 'Nenhuma'}`}
                                      >
                                        Qx: {comp || 'N/I'} • Alerg: {aller || 'Nenhuma'}
                                      </p>
                                    );
                                  })()}
                                </div>
                              </td>

                              {/* Coluna 3: Ficha Clínica */}
                              <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                <div className="inline-flex items-center justify-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (isAnamnesisDone) {
                                        openPatientDossier(part);
                                      } else {
                                        openAnamnesisModal(part);
                                      }
                                    }}
                                    className={`inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                                      isAnamnesisDone
                                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                                        : 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100'
                                    }`}
                                    title={isAnamnesisDone ? 'Ver prontuário clínico completo' : 'Preencher ficha clínica obrigatória'}
                                  >
                                    {isAnamnesisDone ? (
                                      <>
                                        <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                                        <span>Ficha preenchida</span>
                                      </>
                                    ) : (
                                      <>
                                        <ClipboardList className="w-3 h-3 text-blue-600 shrink-0" />
                                        <span>Preencher</span>
                                      </>
                                    )}
                                  </button>
                                  {isAnamnesisDone && (
                                    <button
                                      type="button"
                                      onClick={() => openAnamnesisModal(part)}
                                      className="p-1 text-slate-400 hover:text-blue-600 rounded hover:bg-blue-50 transition cursor-pointer"
                                      title="Editar respostas da anamnese e odontograma"
                                    >
                                      <Edit className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                              </td>

                              {/* Coluna 4: TCLE e PDF */}
                              <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                <div className="inline-flex items-center space-x-1">
                                  <Link
                                    href={`/tcle/${part.id}`}
                                    target="_blank"
                                    className="px-2 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-md text-[11px] font-bold transition inline-flex items-center space-x-1"
                                    title="Abrir TCLE Digital"
                                  >
                                    <FileText className="w-3 h-3 text-indigo-600" />
                                    <span>TCLE</span>
                                  </Link>

                                  <Link
                                    href={`/tcle/${part.id}/pdf`}
                                    target="_blank"
                                    className="px-2 py-1 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-md text-[11px] font-bold transition inline-flex items-center space-x-1"
                                    title="Baixar via PDF"
                                  >
                                    <FileText className="w-3 h-3 text-slate-500" />
                                    <span>PDF</span>
                                  </Link>

                                  <button
                                    type="button"
                                    onClick={() => handleOpenEditPatient(part)}
                                    className="px-2 py-1 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-md text-[11px] font-bold transition inline-flex items-center space-x-1"
                                    title="Editar dados cadastrais"
                                  >
                                    <Edit className="w-3 h-3 text-slate-500" />
                                    <span>Editar</span>
                                  </button>
                                </div>
                              </td>

                              {/* Coluna 5: Decisão de Elegibilidade */}
                              <td className="py-2.5 px-4 text-right whitespace-nowrap">
                                <div className="inline-flex items-center space-x-1.5 justify-end">
                                  <button
                                    type="button"
                                    onClick={() => handleApprove(part.id)}
                                    disabled={!isAnamnesisDone}
                                    className={`px-3 py-1 rounded-lg text-xs font-bold transition inline-flex items-center space-x-1 ${
                                      isAnamnesisDone
                                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs cursor-pointer'
                                        : 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed opacity-60'
                                    }`}
                                    title={
                                      isAnamnesisDone
                                        ? `Confirmar inclusão do participante ${part.researchCode}`
                                        : 'Preencha a ficha clínica antes de incluir'
                                    }
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>Incluir</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => handleOpenReject(part)}
                                    className="px-2 py-1 rounded-lg text-xs font-bold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 transition inline-flex items-center space-x-1"
                                    title="Excluir candidato da pesquisa"
                                  >
                                    <X className="w-3.5 h-3.5 text-red-600" />
                                    <span>Excluir</span>
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            {/* Registro CONSORT de Candidatos Excluídos e Desistências / Perdas de Seguimento */}
            {excludedList.length > 0 && (
              <div className="bg-white rounded-2xl shadow-xs border border-slate-200 overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 bg-red-50/40 flex justify-between items-center">
                  <div>
                    <h3 className="text-sm font-bold text-slate-800">
                      Excluídos na triagem e perdas de seguimento (Registro CONSORT)
                    </h3>
                    <p className="text-xs text-slate-500">
                      Histórico auditável de não-elegibilidade ou descontinuação, com opção de reversão em caso de erro operacional.
                    </p>
                  </div>
                  <span className="px-2.5 py-1 bg-red-100 text-red-800 rounded-full text-xs font-bold">
                    {excludedList.length} registro(s)
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-50 text-slate-600 font-bold uppercase tracking-wider border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-4">Código / Nome</th>
                        <th className="py-2.5 px-3">Motivo registrado (CONSORT)</th>
                        <th className="py-2.5 px-4 text-right">Ação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {excludedList.map((exPart) => (
                        <tr key={exPart.id} className="hover:bg-slate-50/60">
                          <td className="py-2.5 px-4 whitespace-nowrap font-bold text-slate-800">
                            <span className="px-2 py-0.5 bg-slate-200 text-slate-700 font-mono text-[11px] rounded mr-2">
                              {exPart.researchCode}
                            </span>
                            {exPart.patient?.fullName}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600">
                            {exPart.exclusionReason || 'Critério de exclusão / desistência registrada'}
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => handleRestoreExcludedParticipant(exPart.id)}
                              className="px-2.5 py-1 bg-slate-100 hover:bg-blue-50 text-blue-700 border border-slate-300 rounded-lg font-bold text-[11px] transition cursor-pointer"
                            >
                              Reintegrar à triagem
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

                {/* ABA: TRILHA DE AUDITORIA */}
        {activeTab === 'audit' && isAdmin && (() => {
          const allLogs = project.auditLogs || [];

          const filteredLogs = allLogs.filter((log) => {
            const matchesEntity = (() => {
              if (auditEntityFilter === 'ALL') return true;
              const type = (log.entityType || '').toLowerCase();
              const filter = auditEntityFilter.toLowerCase();
              if (filter === 'participant') return type.includes('participant');
              if (filter === 'session') return type.includes('session');
              if (filter === 'consent_signature') return type.includes('consent') || type.includes('signature');
              if (filter === 'project') return type.includes('project');
              return type === filter;
            })();
            const term = auditSearch.trim().toLowerCase();
            if (!term) return matchesEntity;
            const matchesSearch =
              (log.action || '').toLowerCase().includes(term) ||
              (log.changedBy || '').toLowerCase().includes(term) ||
              (log.reason || '').toLowerCase().includes(term) ||
              (log.fieldName || '').toLowerCase().includes(term) ||
              (log.entityType || '').toLowerCase().includes(term) ||
              (log.entityId || '').toLowerCase().includes(term);
            return matchesEntity && matchesSearch;
          });

          return (
            <div className="space-y-6">
              {/* Filtros e Busca de Auditoria */}
              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex-1 flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                    <input
                      type="text"
                      placeholder="Buscar por pesquisador, justificativa, campo ou participante..."
                      value={auditSearch}
                      onChange={(e) => setAuditSearch(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    />
                  </div>

                  <select
                    value={auditEntityFilter}
                    onChange={(e) => setAuditEntityFilter(e.target.value)}
                    className="text-xs border border-slate-300 rounded-xl px-3 py-2 bg-white text-slate-700 focus:outline-none"
                  >
                    <option value="ALL">Todas as Entidades</option>
                    <option value="PARTICIPANT">Participantes & Status</option>
                    <option value="SESSION">Sessões Clínicas</option>
                    <option value="CONSENT_SIGNATURE">Assinaturas TCLE/TALE</option>
                    <option value="PROJECT">Projeto / Equipe</option>
                  </select>
                </div>

                <div className="flex items-center space-x-3 shrink-0">
                  <span className="text-xs text-slate-400">
                    {filteredLogs.length} registro(s) encontrado(s)
                  </span>

                  <button
                    onClick={exportAuditLogsToCSV}
                    className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-xs transition flex items-center space-x-1.5 cursor-pointer"
                    title="Exportar trilha completa em CSV para auditoria e submissão ao CEP"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Exportar (.CSV)</span>
                  </button>
                </div>
              </div>

              {/* Tabela de Trilha de Auditoria */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-50 text-slate-600 font-bold uppercase tracking-wider border-b border-slate-200">
                      <tr>
                        <th className="p-3.5">Data / Hora</th>
                        <th className="p-3.5">Ação</th>
                        <th className="p-3.5">Entidade</th>
                        <th className="p-3.5">Pesquisador</th>
                        <th className="p-3.5">Campo Alterado</th>
                        <th className="p-3.5">Valor Anterior → Novo</th>
                        <th className="p-3.5">Justificativa Clínica</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-[11px]">
                      {filteredLogs.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="p-8 text-center text-slate-400">
                            Nenhum registro de auditoria encontrado para os critérios pesquisados.
                          </td>
                        </tr>
                      ) : (
                        filteredLogs.map((log) => (
                          <tr key={log.id} className="hover:bg-slate-50/70 transition">
                            <td className="p-3.5 whitespace-nowrap text-slate-500 font-mono">
                              {new Date(log.createdAt).toLocaleString('pt-BR')}
                            </td>
                            <td className="p-3.5 whitespace-nowrap">
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                  log.action.includes('RESOLV')
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : log.action.includes('SIGN') || log.action.includes('TCLE')
                                    ? 'bg-indigo-100 text-indigo-800'
                                    : log.action.includes('CREATE') || log.action.includes('INCLUS')
                                    ? 'bg-blue-100 text-blue-800'
                                    : 'bg-slate-100 text-slate-700'
                                }`}
                              >
                                {log.action}
                              </span>
                            </td>
                            <td className="p-3.5 whitespace-nowrap font-mono text-slate-600">
                              {log.entityType}
                            </td>
                            <td className="p-3.5 whitespace-nowrap">
                              <span className="font-bold text-slate-800 block">{log.changedBy}</span>
                              <span className="text-[10px] text-slate-400 block">{log.userEmail}</span>
                            </td>
                            <td className="p-3.5 whitespace-nowrap font-mono font-semibold text-slate-700">
                              {log.fieldName}
                            </td>
                            <td className="p-3.5 text-slate-600 max-w-xs truncate">
                              {log.oldValue ? <span className="line-through text-slate-400 mr-1">{log.oldValue}</span> : null}
                              {log.newValue ? <span className="font-bold text-slate-800">{log.newValue}</span> : '-'}
                            </td>
                            <td className="p-3.5 text-slate-700 max-w-sm">
                              <span className="line-clamp-2" title={log.reason}>
                                {log.reason}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          );
        })()}

        {/* ABA 2: EQUIPE DO ESTUDO & CEGAMENTO */}
        {activeTab === 'team' && (
          <div className="space-y-6">
            
            {/* Banner Educativo Metodológico */}
            <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-2xl p-6">
              <div className="flex items-start space-x-3">
                <ShieldCheck className="w-5 h-5 text-blue-700 mt-0.5 shrink-0" />
                <div>
                  <h3 className="text-base font-bold text-blue-900">
                    Controle Metodológico de Cegamento (Blinding)
                  </h3>
                  <p className="text-xs text-blue-800 mt-1 leading-relaxed">
                    Em ensaios clínicos randomizados (split-mouth ou grupos paralelos), os avaliadores que medem desfechos ou examinam o paciente 
                    <strong> nunca devem saber qual material, grupo ou intervenção foi aplicada em cada lado</strong>. 
                    Membros marcados como <strong>'Avaliador cego'</strong> verão os grupos alocados como <span className="font-mono bg-blue-100 px-1 py-0.5 rounded font-bold inline-flex items-center"><Lock className="w-3 h-3 mr-1 inline" />OCULTO</span>.
                  </p>
                </div>
              </div>
            </div>

            {/* Cabeçalho da Lista de Membros */}
            <div className="bg-white rounded-2xl shadow-xs border border-slate-200 overflow-hidden">
              <div className="p-6 border-b border-slate-100 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Membros e Pesquisadores do Projeto</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Gerencie quem faz parte do estudo, funções e quem deve ser cegado.
                  </p>
                </div>

                <button
                  onClick={() => setShowAddMemberModal(true)}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg shadow-sm transition flex items-center space-x-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Adicionar pesquisador</span>
                </button>
              </div>

              {/* Tabela de Membros da Equipe */}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider border-b border-slate-200">
                    <tr>
                      <th className="p-4">Pesquisador(a)</th>
                      <th className="p-4">Função no Estudo</th>
                      <th className="p-4">Status de Cegamento</th>
                      <th className="p-4 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(project.members || []).map((member) => (
                      <tr key={member.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="p-4">
                          <p className="font-bold text-slate-900 text-sm">{member.user.name}</p>
                          <p className="text-slate-400 text-xs">{member.user.email}</p>
                        </td>

                        <td className="p-4">
                          <select
                            value={member.role}
                            onChange={(e) => handleChangeMemberRole(member.id, e.target.value)}
                            className="border border-slate-300 rounded-lg p-1.5 text-xs font-semibold text-slate-700 bg-white"
                          >
                            <option value="COORDINATOR">Coordenador</option>
                            <option value="CO_ADVISOR">Co-orientador</option>
                            <option value="OPERATOR">Operador</option>
                            <option value="EVALUATOR">Avaliador</option>
                          </select>
                        </td>

                        <td className="p-4">
                          <button
                            onClick={() => handleToggleBlinded(member.id, member.isBlinded)}
                            className={`px-3 py-1.5 rounded-lg font-bold text-xs flex items-center space-x-1.5 transition ${
                              member.isBlinded
                                ? 'bg-purple-100 text-purple-800 hover:bg-purple-200'
                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                            title="Clique para alternar o status de cegamento deste pesquisador"
                          >
                            {member.isBlinded ? (
                              <EyeOff className="w-3.5 h-3.5 text-purple-700" />
                            ) : (
                              <Eye className="w-3.5 h-3.5 text-slate-500" />
                            )}
                            <span>{member.isBlinded ? 'Avaliador cego (ativo)' : 'Não cego (visualiza grupos)'}</span>
                          </button>
                        </td>

                        <td className="p-4 text-right">
                          <button
                            onClick={() => handleRemoveMember(member.id)}
                            className="text-red-500 hover:text-red-700 font-semibold p-1 hover:bg-red-50 rounded"
                            title="Remover pesquisador do projeto"
                          >
                            Remover
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

          </div>
        )}


        {/* ABA 3: RESULTADOS E EXPORTAÇÃO DE DADOS (.CSV) */}
        {activeTab === 'export' && (() => {
          const allSessions = project.participants.flatMap((p) => p.sessions || []);
          const s1Sessions = allSessions.filter((s) => s.sessionNumber === 1);
          const s2Sessions = allSessions.filter((s) => s.sessionNumber === 2);
          const r14Sessions = allSessions.filter((s) => s.sessionNumber === 3);
          const r30Sessions = allSessions.filter((s) => s.sessionNumber === 4);

          const calcPainStats = (sessions: ClinicalSession[], field: 'painScore0h' | 'painScore1h' | 'painScore24h' | 'painScore48h') => {
            const valid = sessions
              .map((s) => s[field])
              .filter((v): v is number => typeof v === 'number' && !isNaN(v));
            if (valid.length === 0) return { mean: 0, sd: 0, sem: 0, ci95: 0, n: 0 };
            const sum = valid.reduce((acc, curr) => acc + curr, 0);
            const mean = sum / valid.length;
            const variance = valid.length > 1
              ? valid.reduce((acc, curr) => acc + Math.pow(curr - mean, 2), 0) / (valid.length - 1)
              : 0;
            const sd = Math.sqrt(variance);
            const sem = valid.length > 0 ? sd / Math.sqrt(valid.length) : 0;
            const ci95 = 1.96 * sem;
            return {
              mean: Number(mean.toFixed(1)),
              sd: Number(sd.toFixed(1)),
              sem: Number(sem.toFixed(2)),
              ci95: Number(ci95.toFixed(1)),
              n: valid.length,
            };
          };

          const s1Pain = {
            h0: calcPainStats(s1Sessions, 'painScore0h'),
            h1: calcPainStats(s1Sessions, 'painScore1h'),
            h24: calcPainStats(s1Sessions, 'painScore24h'),
            h48: calcPainStats(s1Sessions, 'painScore48h'),
          };

          const s2Pain = {
            h0: calcPainStats(s2Sessions, 'painScore0h'),
            h1: calcPainStats(s2Sessions, 'painScore1h'),
            h24: calcPainStats(s2Sessions, 'painScore24h'),
            h48: calcPainStats(s2Sessions, 'painScore48h'),
          };

          // Cálculo de Delta SGU (Unidades da Escala Vita Classical) Boca Dividida com Estatística Pareada
          const deltasR: number[] = [];
          const deltasL: number[] = [];
          const pairedDiffs: number[] = [];

          project.participants.forEach((p) => {
            const s1 = p.sessions?.find((s) => s.sessionNumber === 1);
            const latest = p.sessions?.filter((s) => s.sessionNumber > 1).sort((a, b) => b.sessionNumber - a.sessionNumber)[0];
            if (s1 && latest && s1.shadeRight && latest.shadeRight && s1.shadeLeft && latest.shadeLeft) {
              const sguS1R = getVitaSGU(s1.shadeRight);
              const sguLatR = getVitaSGU(latest.shadeRight);
              const sguS1L = getVitaSGU(s1.shadeLeft);
              const sguLatL = getVitaSGU(latest.shadeLeft);
              if (sguS1R > 0 && sguLatR > 0 && sguS1L > 0 && sguLatL > 0) {
                const dR = sguS1R - sguLatR;
                const dL = sguS1L - sguLatL;
                deltasR.push(dR);
                deltasL.push(dL);
                pairedDiffs.push(dR - dL);
              }
            }
          });

          const deltaCount = deltasR.length;
          const avgDeltaR = deltaCount > 0 ? Number((deltasR.reduce((a, b) => a + b, 0) / deltaCount).toFixed(1)) : 0;
          const avgDeltaL = deltaCount > 0 ? Number((deltasL.reduce((a, b) => a + b, 0) / deltaCount).toFixed(1)) : 0;
          
          const sdDeltaR = deltaCount > 1
            ? Number(Math.sqrt(deltasR.reduce((a, b) => a + Math.pow(b - avgDeltaR, 2), 0) / (deltaCount - 1)).toFixed(1))
            : 0;
          const sdDeltaL = deltaCount > 1
            ? Number(Math.sqrt(deltasL.reduce((a, b) => a + Math.pow(b - avgDeltaL, 2), 0) / (deltaCount - 1)).toFixed(1))
            : 0;

          const meanDiff = deltaCount > 0 ? Number((pairedDiffs.reduce((a, b) => a + b, 0) / deltaCount).toFixed(2)) : 0;
          const sdDiff = deltaCount > 1
            ? Number(Math.sqrt(pairedDiffs.reduce((a, b) => a + Math.pow(b - meanDiff, 2), 0) / (deltaCount - 1)).toFixed(2))
            : 0;

          const peakPainAll = Math.max(
            s1Pain.h0.mean, s1Pain.h1.mean, s1Pain.h24.mean, s1Pain.h48.mean,
            s2Pain.h0.mean, s2Pain.h1.mean, s2Pain.h24.mean, s2Pain.h48.mean
          );

          return (
            <div className="space-y-6">
              {/* Cabeçalho da Aba de Resultados & Central de Exportação Unificada */}
              <div className="bg-white rounded-2xl shadow-xs border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Bioestatística e resultados do ensaio</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Desfechos clínicos primários (cinética de dor EVA, desfechos operatórios e eficácia clínica) e exportação científica.
                  </p>
                </div>

                <div className="flex items-center space-x-2 shrink-0">
                  {/* Botão Primário: Exportar Planilha Excel (.XLSX) Modelo UEPG */}
                  <button
                    onClick={exportToExcel}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs transition flex items-center space-x-1.5"
                    title="Exportar planilha Excel (.XLSX) com as 6 abas formatadas do modelo UEPG (Geral, SGU, WID FINAL, SD VAS, IG VAS, EEO) e fórmulas automáticas"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>Exportar Excel (.XLSX)</span>
                  </button>

                  {/* Dropdown de Exportações Especializadas para Softwares Estatísticos */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setShowExportMenu(!showExportMenu)}
                      className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs rounded-xl border border-slate-300 shadow-2xs transition flex items-center space-x-1.5"
                      title="Opções especializadas de exportação (SPSS, R, Prism, Codebook)"
                    >
                      <BarChart3 className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Softwares estatísticos</span>
                      <ChevronDown className="w-3 h-3 text-slate-400" />
                    </button>

                    {showExportMenu && (
                      <div className="absolute right-0 mt-2 w-72 bg-white rounded-xl shadow-xl border border-slate-200 py-1.5 z-30 text-xs divide-y divide-slate-100">
                        <div className="px-3 py-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100">
                          Formatos para pacotes estatísticos
                        </div>
                        <div className="py-1">
                          <button
                            type="button"
                            onClick={() => { exportToCSV(); setShowExportMenu(false); }}
                            className="w-full text-left px-3.5 py-2 hover:bg-slate-50 flex items-center space-x-2.5 text-slate-700"
                          >
                            <Download className="w-4 h-4 text-blue-600 shrink-0" />
                            <div>
                              <div className="font-bold text-slate-800">Planilha modelo (.CSV)</div>
                              <div className="text-[10px] text-slate-400">6 seções em texto separado por ponto-e-vírgula</div>
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() => { exportNumericCSV(); setShowExportMenu(false); }}
                            className="w-full text-left px-3.5 py-2 hover:bg-slate-50 flex items-center space-x-2.5 text-slate-700"
                          >
                            <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
                            <div>
                              <div className="font-bold text-slate-800">Banco numérico codificado</div>
                              <div className="text-[10px] text-slate-400">Variáveis numéricas prontas para SPSS, R e Jamovi</div>
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() => { downloadRScript(); setShowExportMenu(false); }}
                            className="w-full text-left px-3.5 py-2 hover:bg-slate-50 flex items-center space-x-2.5 text-slate-700"
                          >
                            <FileCode className="w-4 h-4 text-blue-600 shrink-0" />
                            <div>
                              <div className="font-bold text-slate-800">Script R (.R)</div>
                              <div className="text-[10px] text-slate-400">Importação, rotulagem de fatores e testes pareados</div>
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() => { downloadSPSSScript(); setShowExportMenu(false); }}
                            className="w-full text-left px-3.5 py-2 hover:bg-slate-50 flex items-center space-x-2.5 text-slate-700"
                          >
                            <FileSpreadsheet className="w-4 h-4 text-red-600 shrink-0" />
                            <div>
                              <div className="font-bold text-slate-800">Syntax IBM SPSS (.SPS)</div>
                              <div className="text-[10px] text-slate-400">Comandos automáticos de rotulagem e análise</div>
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() => { downloadGraphPadData(); setShowExportMenu(false); }}
                            className="w-full text-left px-3.5 py-2 hover:bg-slate-50 flex items-center space-x-2.5 text-slate-700"
                          >
                            <Activity className="w-4 h-4 text-purple-600 shrink-0" />
                            <div>
                              <div className="font-bold text-slate-800">GraphPad Prism (.TXT)</div>
                              <div className="text-[10px] text-slate-400">Delimitado por tabulação pronto para colar</div>
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() => { downloadCodebookTxt(); setShowExportMenu(false); }}
                            className="w-full text-left px-3.5 py-2 hover:bg-slate-50 flex items-center space-x-2.5 text-slate-700"
                          >
                            <FileText className="w-4 h-4 text-slate-500 shrink-0" />
                            <div>
                              <div className="font-bold text-slate-800">Dicionário de variáveis (codebook)</div>
                              <div className="text-[10px] text-slate-400">Metadados de codificação e escalas (.txt)</div>
                            </div>
                          </button>
                        </div>

                        {!isBlindedUser && (
                          <div className="py-1">
                            <button
                              type="button"
                              onClick={() => { exportCadastralToCSV(); setShowExportMenu(false); }}
                              className="w-full text-left px-3.5 py-2 hover:bg-slate-50 flex items-center space-x-2.5 text-slate-700"
                            >
                              <ClipboardList className="w-4 h-4 text-amber-600 shrink-0" />
                              <div>
                                <div className="font-bold text-amber-900">Cadastro geral identificado</div>
                                <div className="text-[10px] text-amber-700">Restrito à coordenação do estudo</div>
                              </div>
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Indicadores Bioestatísticos Principais */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-2xs">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Sessões Realizadas</p>
                  <p className="text-xl font-black text-slate-900 mt-0.5">{allSessions.length}</p>
                  <p className="text-[10px] text-slate-500 mt-0.5">S1: {s1Sessions.length} • S2: {s2Sessions.length} • Ret: {r14Sessions.length + r30Sessions.length}</p>
                </div>

                <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-2xs">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Eficácia estética / ΔSGU</p>
                  <p className="text-xl font-black text-emerald-600 mt-0.5">
                    +{deltaCount > 0 ? ((avgDeltaR + avgDeltaL) / 2).toFixed(1) : 0} <span className="text-xs font-normal text-slate-400">ΔSGU</span>
                  </p>
                  <p className="text-[10px] text-slate-500 mt-0.5">Escala VITA Classical (quando aferido)</p>
                </div>

                <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-2xs">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Pico médio de dor</p>
                  <p className="text-xl font-black text-amber-600 mt-0.5">
                    {peakPainAll} <span className="text-xs text-slate-400 font-normal">/ 10</span>
                  </p>
                  <p className="text-[10px] text-slate-500 mt-0.5">Escala Visual Analógica (EVA)</p>
                </div>

                <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-2xs">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Taxa de Conclusão</p>
                  <p className="text-xl font-black text-blue-600 mt-0.5">
                    {approvedList.length > 0 ? Math.round((allCompletedVisits.length / approvedList.length) * 100) : 0}%
                  </p>
                  <p className="text-[10px] text-slate-500 mt-0.5">{allCompletedVisits.length} de {approvedList.length} com {studyProtocol.sessions.length}/{studyProtocol.sessions.length} sessões</p>
                </div>
              </div>

              {/* Gráficos Clínicos Comparativos */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                
                {/* Gráfico 1: Curva de Sensibilidade Dentinária EVA (0h, 1h, 24h, 48h) com Barras de Erro */}
                <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2">
                        <Zap className="w-5 h-5 text-amber-600" />
                        <h3 className="text-base font-bold text-slate-900">Cinética de dor e sensibilidade (EVA)</h3>
                      </div>
                      <span className="text-xs font-semibold text-slate-400">Média ± DP (0-10)</span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      Média ± Desvio Padrão (DP) e Intervalo de Confiança (IC 95%) ao longo de 48 horas pós-atendimento.
                    </p>
                  </div>

                  {allSessions.length === 0 ? (
                    <div className="py-12 text-center text-slate-400 text-xs">
                      Nenhuma sessão com registro de sensibilidade ainda.
                    </div>
                  ) : (
                    <div className="mt-6">
                      {/* Gráfico em Barras Comparativas com Barras de Erro */}
                      <div className="flex items-end justify-between h-48 border-b border-slate-200 px-4 pb-2 pt-6">
                        {[
                          { label: '0h (Imed.)', key: 'h0' as const },
                          { label: '1h Pós', key: 'h1' as const },
                          { label: '24h Pós', key: 'h24' as const },
                          { label: '48h Pós', key: 'h48' as const },
                        ].map((tp) => {
                          const v1 = s1Pain[tp.key];
                          const v2 = s2Pain[tp.key];
                          const h1Pct = Math.max(8, (v1.mean / 10) * 100);
                          const h2Pct = Math.max(8, (v2.mean / 10) * 100);

                          return (
                            <div key={tp.key} className="flex flex-col items-center space-y-2 flex-1">
                              <div className="flex items-end space-x-2.5 h-36">
                                {/* Barra S1 com Barra de Erro */}
                                <div className="flex flex-col items-center relative">
                                  <span className="text-[9px] font-black text-blue-700 mb-1" title={`Média: ${v1.mean} ± DP: ${v1.sd} (N=${v1.n})`}>
                                    {v1.mean} <span className="font-normal text-[8px] text-slate-400">±{v1.sd}</span>
                                  </span>
                                  <div className="relative">
                                    <div
                                      style={{ height: `${h1Pct}%` }}
                                      className="w-5 sm:w-8 bg-blue-500 rounded-t-md shadow-xs transition-all"
                                      title={`Sessão 1 (${tp.label}): Média ${v1.mean} ± DP ${v1.sd} | IC95% [${Math.max(0, v1.mean - v1.ci95).toFixed(1)} - ${Math.min(10, v1.mean + v1.ci95).toFixed(1)}]`}
                                    />
                                  </div>
                                </div>

                                {/* Barra S2 com Barra de Erro */}
                                <div className="flex flex-col items-center relative">
                                  <span className="text-[9px] font-black text-indigo-700 mb-1" title={`Média: ${v2.mean} ± DP: ${v2.sd} (N=${v2.n})`}>
                                    {v2.mean} <span className="font-normal text-[8px] text-slate-400">±{v2.sd}</span>
                                  </span>
                                  <div className="relative">
                                    <div
                                      style={{ height: `${h2Pct}%` }}
                                      className="w-5 sm:w-8 bg-indigo-400 rounded-t-md shadow-xs transition-all"
                                      title={`Sessão 2 (${tp.label}): Média ${v2.mean} ± DP ${v2.sd} | IC95% [${Math.max(0, v2.mean - v2.ci95).toFixed(1)} - ${Math.min(10, v2.mean + v2.ci95).toFixed(1)}]`}
                                    />
                                  </div>
                                </div>
                              </div>
                              <span className="text-[11px] font-bold text-slate-600 text-center">{tp.label}</span>
                            </div>
                          );
                        })}
                      </div>

                      {/* Legenda do Gráfico */}
                      <div className="mt-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs pt-2 border-t border-slate-100">
                        <div className="flex items-center space-x-4">
                          <div className="flex items-center space-x-1.5">
                            <span className="w-3 h-3 rounded bg-blue-500 inline-block" />
                            <span className="text-slate-600 font-semibold">1ª Aplicação (S1)</span>
                          </div>
                          <div className="flex items-center space-x-1.5">
                            <span className="w-3 h-3 rounded bg-indigo-400 inline-block" />
                            <span className="text-slate-600 font-semibold">2ª Aplicação (S2)</span>
                          </div>
                        </div>
                        <span className="text-[10px] text-slate-400 italic">Pico em 1h-24h com remissão em 48h</span>
                      </div>
                    </div>
                  )}

                  <div className="mt-4 p-3 bg-slate-50 border border-slate-100 rounded-xl text-[11px] text-slate-600 flex items-start space-x-1.5">
                    <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                    <span><strong>Interpretação clínica:</strong> O perfil cinético da dor pós-operatória reflete a resposta inflamatória e nociceptiva das primeiras horas após a intervenção clínica, decrescendo progressivamente ao longo de 48 horas.</span>
                  </div>
                </div>

                {/* Gráfico 2: Eficácia de Clareamento Dental (Delta SGU - Boca Dividida) */}
                <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2">
                        <Sparkles className="w-5 h-5 text-blue-600" />
                        <h3 className="text-base font-bold text-slate-900">Eficácia estética e alteração de cor (ΔSGU VITA)</h3>
                      </div>
                      <span className="text-xs font-semibold text-slate-400">Escala VITA Classical</span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      Alteração média por hemi-arco em unidades da guia Vita (quando aplicável ao protocolo de pesquisa).
                    </p>
                  </div>

                  {deltaCount === 0 ? (
                    <div className="py-12 text-center text-slate-400 text-xs">
                      Os deltas de cor (ΔSGU) serão calculados assim que as sessões de acompanhamento (S2, 14d ou 30d) forem registradas.
                    </div>
                  ) : (
                    <div className="mt-6 space-y-5">
                      {/* Hemi-arco Direito */}
                      <div>
                        <div className="flex justify-between items-center text-xs mb-1.5">
                          <span className="font-bold text-slate-700">Hemi-arco Direito (13 a 11)</span>
                          <span className="font-mono font-black text-emerald-700 text-sm">
                            +{avgDeltaR} <span className="text-xs text-slate-400 font-normal">± {sdDeltaR} ΔSGU</span>
                          </span>
                        </div>
                        <div className="w-full bg-slate-100 h-4 rounded-full overflow-hidden border border-slate-200 p-0.5">
                          <div
                            className="bg-gradient-to-r from-emerald-400 to-emerald-600 h-full rounded-full transition-all duration-500"
                            style={{ width: `${Math.min(100, (avgDeltaR / 12) * 100)}%` }}
                          />
                        </div>
                        <span className="text-[10px] text-slate-400 mt-0.5 block">
                          Alteração de cor média no quadrante direito (Média ± DP).
                        </span>
                      </div>

                      {/* Hemi-arco Esquerdo */}
                      <div>
                        <div className="flex justify-between items-center text-xs mb-1.5">
                          <span className="font-bold text-slate-700">Hemi-arco Esquerdo (21 a 23)</span>
                          <span className="font-mono font-black text-indigo-700 text-sm">
                            +{avgDeltaL} <span className="text-xs text-slate-400 font-normal">± {sdDeltaL} ΔSGU</span>
                          </span>
                        </div>
                        <div className="w-full bg-slate-100 h-4 rounded-full overflow-hidden border border-slate-200 p-0.5">
                          <div
                            className="bg-gradient-to-r from-indigo-400 to-indigo-600 h-full rounded-full transition-all duration-500"
                            style={{ width: `${Math.min(100, (avgDeltaL / 12) * 100)}%` }}
                          />
                        </div>
                        <span className="text-[10px] text-slate-400 mt-0.5 block">
                          Alteração de cor média no quadrante esquerdo (Média ± DP).
                        </span>
                      </div>

                      <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl flex items-center justify-between text-xs">
                        <div>
                          <span className="text-blue-900 font-semibold block">Diferença pareada inter-grupos:</span>
                          <span className="text-[10px] text-blue-700">Teste t pareado / Wilcoxon boca dividida</span>
                        </div>
                        <span className="font-mono font-bold text-blue-900 text-sm">
                          {Math.abs(meanDiff)} ± {sdDiff} ΔSGU
                        </span>
                      </div>
                    </div>
                  )}

                  <div className="mt-4 p-3 bg-slate-50 border border-slate-100 rounded-xl text-[11px] text-slate-600 flex items-start space-x-1.5">
                    <Info className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                    <span><strong>Padrão de Pesquisa:</strong> A ordem dos 16 tons da Vita Classical por luminosidade é: B1 (1), A1 (2), B2 (3), D2 (4), A2 (5), C1 (6), C2 (7), D4 (8), A3 (9), D3 (10), B3 (11), A3.5 (12), B4 (13), C3 (14), A4 (15), C4 (16).</span>
                  </div>
                </div>

              </div>


              {/* Seção de Questionários Clínicos (eCRFs / PROMs) & Exportação Estatística */}
              <div className="bg-white rounded-2xl shadow-xs border border-slate-200 overflow-hidden">
                <div className="p-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-slate-50/50">
                  <div>
                    <div className="flex items-center space-x-2">
                      <ClipboardList className="w-5 h-5 text-indigo-600" />
                      <h3 className="text-base font-bold text-slate-900">
                        Questionários clínicos eletrônicos (eCRFs / PROMs)
                      </h3>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      Adesão do paciente (Patient-Reported Outcome Measures) e exportação de matrizes tabulares dedicadas para SPSS, R, Jamovi e GraphPad Prism.
                    </p>
                  </div>

                  <Link
                    href={`/construtor?projectId=${project.id}`}
                    className="text-xs font-bold text-blue-600 hover:text-blue-800 flex items-center space-x-1"
                  >
                    <span>+ Gerenciar formulários no construtor</span>
                    <span>→</span>
                  </Link>
                </div>

                {project.forms.length === 0 ? (
                  <div className="p-8 text-center text-slate-400 text-xs">
                    Nenhum formulário eCRF cadastrado neste projeto. Crie questionários personalizados no{' '}
                    <Link href={`/construtor?projectId=${project.id}`} className="text-blue-600 underline font-bold">
                      Construtor de fichas
                    </Link>.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {project.forms.map((form) => {
                      let questionCount = 0;
                      try {
                        const qList = JSON.parse(form.questionsJson || '[]');
                        questionCount = qList.filter((q: any) => q.type !== 'instruction').length;
                      } catch {
                        questionCount = 0;
                      }

                      // Calcular quantos participantes responderam este form
                      const totalApproved = approvedList.length;
                      const respondedCount = project.participants.filter((p) =>
                        p.responses?.some((r) => r.formId === form.id)
                      ).length;
                      const complianceRate = totalApproved > 0 ? Math.round((respondedCount / totalApproved) * 100) : 0;

                      const isPatient = form.description?.includes('Preenchido por: Paciente') ||
                        studyProtocol.forms?.some((f) => f.title.toLowerCase() === form.title.toLowerCase() && f.respondent === 'PATIENT');
                      const freqMatch = form.description?.match(/Frequência:\s*([^|]+)/);
                      const freqLabel = freqMatch ? freqMatch[1].trim() : null;

                      return (
                        <div
                          key={form.id}
                          className="p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 hover:bg-slate-50/60 transition"
                        >
                          <div className="space-y-1 max-w-xl">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-slate-800 text-sm">{form.title}</span>
                              <span className="px-2 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 rounded text-[10px] font-bold">
                                {questionCount} {questionCount === 1 ? 'questão' : 'questões'}
                              </span>
                              {isPatient ? (
                                <span className="px-2 py-0.5 bg-purple-50 text-purple-700 border border-purple-200 rounded text-[10px] font-bold inline-flex items-center gap-1">
                                  👤 Paciente (PROM)
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 bg-sky-50 text-sky-700 border border-sky-200 rounded text-[10px] font-bold inline-flex items-center gap-1">
                                  🩺 Pesquisador (eCRF)
                                </span>
                              )}
                              {freqLabel && (
                                <span className="px-2 py-0.5 bg-amber-50 text-amber-800 border border-amber-200 rounded text-[10px] font-bold inline-flex items-center gap-1">
                                  📅 {freqLabel}
                                </span>
                              )}
                            </div>
                            {form.description && (
                              <p className="text-xs text-slate-500 line-clamp-1">{form.description}</p>
                            )}
                            <div className="flex items-center space-x-4 pt-1 text-[11px] text-slate-400">
                              <span>
                                Respostas recebidas:{' '}
                                <strong className="text-slate-700">{respondedCount}</strong> de{' '}
                                <strong className="text-slate-700">{totalApproved}</strong> participantes ativos
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center space-x-4 shrink-0">
                            {/* Barra de Taxa de Adesão */}
                            <div className="w-32 hidden sm:block">
                              <div className="flex justify-between text-[10px] font-bold text-slate-500 mb-1">
                                <span>Adesão</span>
                                <span className={complianceRate === 100 ? 'text-emerald-600' : 'text-slate-700'}>
                                  {complianceRate}%
                                </span>
                              </div>
                              <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden border border-slate-200">
                                <div
                                  className={`h-full rounded-full transition-all ${
                                    complianceRate === 100
                                      ? 'bg-emerald-500'
                                      : complianceRate >= 50
                                      ? 'bg-blue-500'
                                      : 'bg-amber-500'
                                  }`}
                                  style={{ width: `${complianceRate}%` }}
                                />
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              {/* Botão de Exportação Especializada */}
                              <button
                                type="button"
                                onClick={() => exportFormToCSV(form.id)}
                                className="h-8 px-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-lg text-xs font-semibold transition flex items-center space-x-1.5 shadow-2xs cursor-pointer"
                                title="Exportar planilha CSV com colunas de cada pergunta e escore total pronto para SPSS"
                              >
                                <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 20 20">
                                  <path d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm3.293-7.707a1 1 0 011.414 0L9 10.586V3a1 1 0 112 0v7.586l1.293-1.293a1 1 0 111.414 1.414l-3 3a1 1 0 01-1.414 0l-3-3a1 1 0 010-1.414z" />
                                </svg>
                                <span>Exportar (.CSV)</span>
                              </button>

                              {/* Excluir Formulário */}
                              <button
                                type="button"
                                onClick={() => handleDeleteForm(form.id, form.title)}
                                className="h-8 w-8 flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 border border-slate-200 hover:border-red-300 rounded-lg transition cursor-pointer shadow-2xs"
                                title="Excluir este formulário e desvincular do estudo"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {/* ABA: DADOS & CONFIGURAÇÕES DO ESTUDO CLÍNICO (INCORPORADA À PÁGINA) */}
        {activeTab === 'settings' && (() => {
          const totalApproved = (project.participants || []).filter((p) => p.status === 'APPROVED').length;
          const totalPending = (project.participants || []).filter((p) => p.status === 'PENDING').length;
          const totalMembers = (project.members || []).length;
          const totalForms = (project.forms || []).length;

          return (
            <div className="space-y-6 max-w-5xl animate-in fade-in duration-200">
              {/* Feedback de Sucesso */}
              {projectEditSuccess && (
                <div className="p-4 bg-emerald-50 border border-emerald-300 rounded-2xl flex items-center justify-between text-emerald-900 text-xs font-bold shadow-xs">
                  <div className="flex items-center space-x-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Alterações do estudo clínico salvas com sucesso no banco de dados!</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setProjectEditSuccess(false)}
                    className="p-1 hover:bg-emerald-100 rounded-lg text-emerald-700 transition cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <form onSubmit={handleSaveProjectEdit} className="space-y-6">
                {/* CARD 1: IDENTIFICAÇÃO DO PROJETO */}
                <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-5">
                  <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                    <div className="flex items-center space-x-3">
                      <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                        <Sliders className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="text-base font-bold text-slate-900">
                          Identificação & Dados Cadastrais
                        </h3>
                        <p className="text-xs text-slate-500">
                          Informações gerais do projeto registradas na instituição e comitê de ética (CEP/CONEP).
                        </p>
                      </div>
                    </div>

                    {/* Status Badge no topo do card */}
                    <div className="hidden sm:flex items-center">
                      {editProjectStatus === 'ACTIVE' && (
                        <span className="px-3 py-1 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-full text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs">
                          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                          <span>Em andamento / ativo</span>
                        </span>
                      )}
                      {editProjectStatus === 'COMPLETED' && (
                        <span className="px-3 py-1 bg-blue-50 text-blue-800 border border-blue-200 rounded-full text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs">
                          <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" />
                          <span>Finalizado / concluído</span>
                        </span>
                      )}
                      {editProjectStatus === 'CANCELLED' && (
                        <span className="px-3 py-1 bg-rose-50 text-rose-800 border border-rose-200 rounded-full text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs">
                          <X className="w-3.5 h-3.5 text-rose-600" />
                          <span>Cancelado / interrompido</span>
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="space-y-4">
                    {/* Nome do Projeto */}
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                        Nome do projeto / ensaio clínico <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={editProjectName}
                        onChange={(e) => setEditProjectName(e.target.value)}
                        placeholder="Ex: Clareamento Dental em Consultório: HP 6% vs CP 37% (Split-Mouth)"
                        className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-medium text-slate-900 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 focus:outline-none transition shadow-2xs"
                      />
                      <p className="text-[11px] text-slate-400 mt-1">
                        Título oficial do estudo utilizado em relatórios do CEP, termos de consentimento e publicações científicas.
                      </p>
                    </div>

                    {/* Descrição / Hipótese */}
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                        Descrição / hipótese do estudo <span className="text-slate-400 font-normal">(Opcional)</span>
                      </label>
                      <textarea
                        rows={4}
                        value={editProjectDesc}
                        onChange={(e) => setEditProjectDesc(e.target.value)}
                        placeholder="Descreva os objetivos principais, hipótese clínica e delineamento metodológico deste ensaio..."
                        className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm text-slate-800 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 focus:outline-none transition shadow-2xs leading-relaxed"
                      />
                      <p className="text-[11px] text-slate-400 mt-1">
                        Resumo dos objetivos científicos acessível a toda a equipe de pesquisadores do estudo.
                      </p>
                    </div>

                    {/* Status do Estudo */}
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                        Status do estudo
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <button
                          type="button"
                          onClick={() => setEditProjectStatus('ACTIVE')}
                          className={`p-4 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${
                            editProjectStatus === 'ACTIVE'
                              ? 'bg-emerald-50/70 border-emerald-400 ring-2 ring-emerald-200'
                              : 'bg-slate-50/60 border-slate-200 hover:bg-slate-100/70'
                          }`}
                        >
                          <div className="flex items-center space-x-2">
                            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                            <span className="text-xs font-bold text-slate-800">Em andamento / ativo</span>
                          </div>
                          <p className="text-[11px] text-slate-500 mt-2 leading-snug">
                            Recebendo novos voluntários, triagens e atendimentos clínicos regulares.
                          </p>
                        </button>

                        <button
                          type="button"
                          onClick={() => setEditProjectStatus('COMPLETED')}
                          className={`p-4 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${
                            editProjectStatus === 'COMPLETED'
                              ? 'bg-blue-50/70 border-blue-400 ring-2 ring-blue-200'
                              : 'bg-slate-50/60 border-slate-200 hover:bg-slate-100/70'
                          }`}
                        >
                          <div className="flex items-center space-x-2">
                            <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" />
                            <span className="text-xs font-bold text-slate-800">Finalizado / concluído</span>
                          </div>
                          <p className="text-[11px] text-slate-500 mt-2 leading-snug">
                            Protocolo finalizado. Bloqueado para novas inclusões de pacientes.
                          </p>
                        </button>

                        <button
                          type="button"
                          onClick={() => setEditProjectStatus('CANCELLED')}
                          className={`p-4 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${
                            editProjectStatus === 'CANCELLED'
                              ? 'bg-rose-50/70 border-rose-400 ring-2 ring-rose-200'
                              : 'bg-slate-50/60 border-slate-200 hover:bg-slate-100/70'
                          }`}
                        >
                          <div className="flex items-center space-x-2">
                            <X className="w-3.5 h-3.5 text-rose-600" />
                            <span className="text-xs font-bold text-slate-800">Cancelado / interrompido</span>
                          </div>
                          <p className="text-[11px] text-slate-500 mt-2 leading-snug">
                            Interrompido antes da conclusão prevista por critérios clínicos ou regulatórios.
                          </p>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* BARRA DE AÇÕES INFERIOR */}
                <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 sticky bottom-4 z-20">
                  <div className="text-xs text-slate-500">
                    <span className="font-semibold text-slate-700">Conformidade GCP:</span> As alterações são registradas na trilha de auditoria do estudo.
                  </div>

                  <div className="flex items-center space-x-3 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        if (project) {
                          setEditProjectName(project.name);
                          setEditProjectDesc(project.description || '');
                          setEditProjectStatus(
                            project.status === 'COMPLETED' ? 'COMPLETED' : project.status === 'CANCELLED' ? 'CANCELLED' : 'ACTIVE'
                          );
                        }
                      }}
                      className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition cursor-pointer border border-slate-200"
                    >
                      Descartar alterações
                    </button>

                    <button
                      type="submit"
                      disabled={savingProjectEdit || !editProjectName.trim()}
                      className="px-6 py-2.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-xs transition disabled:opacity-50 flex items-center gap-2 cursor-pointer"
                    >
                      {savingProjectEdit ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          <span>Salvando alterações...</span>
                        </>
                      ) : (
                        <>
                          <Check className="w-4 h-4" />
                          <span>Salvar alterações do estudo</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </form>
            </div>
          );
        })()}

          </main>
        </div>
      </div>

      {/* Modal de Alocação de Randomização / Grupos */}
      {showAllocationModal && allocatingParticipant && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full border border-slate-200 max-h-[92vh] flex flex-col overflow-hidden">
            {/* Header */}
            <div className="p-5 pb-3 border-b border-slate-100 flex items-start justify-between bg-white shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0 border border-indigo-100">
                  <Shuffle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900 leading-snug">Alocação de randomização</h3>
                  <p className="text-xs text-slate-500">
                    Defina o grupo do voluntário. Novos grupos criados ficam salvos no estudo para outros pacientes.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAllocationModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 bg-slate-50 border-b border-slate-100 flex items-center justify-between text-xs">
              <div>
                <span className="text-slate-500 text-[11px] block">Participante sendo alocado:</span>
                <strong className="text-slate-900 font-bold">{allocatingParticipant.patient.fullName}</strong>
              </div>
              <span className="font-mono font-bold text-blue-700 bg-white px-2.5 py-1 rounded-lg border border-slate-200 shadow-2xs">
                {allocatingParticipant.researchCode}
              </span>
            </div>

            <form onSubmit={handleSaveAllocation} className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              {/* Randomização Automatizada em Bloco Balanceado */}
              <div className="p-3.5 bg-gradient-to-r from-indigo-50 to-blue-50 border border-indigo-200 rounded-2xl space-y-2.5 shadow-2xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-indigo-950 text-xs flex items-center gap-1.5">
                    <Shuffle className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Randomização automatizada em bloco</span>
                  </span>
                  <span className="text-[10px] text-indigo-800 font-semibold bg-indigo-100 px-2 py-0.5 rounded-full border border-indigo-200">
                    Padrão CONSORT / GCP
                  </span>
                </div>
                <p className="text-[11px] text-indigo-900/80 leading-relaxed">
                  Sorteia o grupo (ou a combinação de lados no split-mouth) mantendo o balanceamento estocástico de voluntários entre os braços para eliminar viés de seleção.
                </p>
                <button
                  type="button"
                  onClick={handleAutoRandomize}
                  className="w-full py-2 px-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs transition flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                >
                  <Shuffle className="w-4 h-4" />
                  <span>Randomizar paciente agora</span>
                </button>
              </div>

              {/* Seletor de Lateralidade para Boca Dividida (Exibido APENAS quando o desenho do estudo é SPLIT_MOUTH) */}
              {studyProtocol.studyDesign === 'SPLIT_MOUTH' && (
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                      <span>👄</span>
                      <span>Configuração por hemi-arco (boca dividida)</span>
                    </span>
                    <span className="text-[10px] text-slate-500">Q1/Q4 vs Q2/Q3</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    <div>
                      <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">
                        Hemi-arco Direito (13-11 / 43-41):
                      </label>
                      <select
                        value={allocatedGroupInput.includes('Direito:') ? (allocatedGroupInput.split('|')[0]?.replace('Direito:', '').trim() || '') : ''}
                        onChange={(e) => {
                          const rightG = e.target.value;
                          const currentLeft = allocatedGroupInput.includes('Esquerdo:') ? (allocatedGroupInput.split('|')[1]?.replace('Esquerdo:', '').trim() || '') : '';
                          const leftG = currentLeft || (availableStudyGroups.find(g => g !== rightG) || '');
                          setAllocatedGroupInput(`Direito: ${rightG} | Esquerdo: ${leftG}`);
                        }}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-xs text-slate-800 font-semibold focus:ring-2 focus:ring-blue-500"
                      >
                        <option value="">Selecione o grupo/gel...</option>
                        {availableStudyGroups.map((g) => (
                          <option key={g} value={g}>{g}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">
                        Hemi-arco Esquerdo (21-23 / 31-33):
                      </label>
                      <select
                        value={allocatedGroupInput.includes('Esquerdo:') ? (allocatedGroupInput.split('|')[1]?.replace('Esquerdo:', '').trim() || '') : ''}
                        onChange={(e) => {
                          const leftG = e.target.value;
                          const currentRight = allocatedGroupInput.includes('Direito:') ? (allocatedGroupInput.split('|')[0]?.replace('Direito:', '').trim() || '') : '';
                          const rightG = currentRight || (availableStudyGroups.find(g => g !== leftG) || '');
                          setAllocatedGroupInput(`Direito: ${rightG} | Esquerdo: ${leftG}`);
                        }}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-xs text-slate-800 font-semibold focus:ring-2 focus:ring-blue-500"
                      >
                        <option value="">Selecione o grupo/gel...</option>
                        {availableStudyGroups.map((g) => (
                          <option key={g} value={g}>{g}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {/* Seção 1: Grupos Salvos para este Estudo */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block font-bold text-slate-700 uppercase tracking-wider text-[11px]">
                    Grupos Disponíveis no Estudo ({availableStudyGroups.length})
                  </label>
                  <span className="text-[10px] text-slate-400">Clique para selecionar</span>
                </div>

                {availableStudyGroups.length > 0 ? (
                  <div className="space-y-2 max-h-[220px] overflow-y-auto p-0.5">
                    {availableStudyGroups.map((grp) => {
                      const isSelected = allocatedGroupInput === grp;
                      const count = (project?.participants || []).filter((p) => p.group === grp).length;
                      return (
                        <div
                          key={grp}
                          onClick={() => setAllocatedGroupInput(grp)}
                          className={`p-3 rounded-xl border transition flex items-center justify-between cursor-pointer ${
                            isSelected
                              ? 'bg-blue-50/70 border-blue-500 ring-2 ring-blue-200 shadow-xs'
                              : 'bg-white border-slate-200 hover:border-slate-300 shadow-2xs'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                                isSelected ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-300 bg-white'
                              }`}
                            >
                              {isSelected && <Check className="w-2.5 h-2.5" />}
                            </div>
                            <span className={`font-bold truncate text-xs ${isSelected ? 'text-blue-900' : 'text-slate-800'}`}>
                              {grp}
                            </span>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600">
                              {count} paciente{count === 1 ? '' : 's'}
                            </span>
                            {count === 0 && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleRemoveStudyGroup(grp);
                                }}
                                className="text-slate-400 hover:text-red-600 p-1 rounded hover:bg-slate-100 transition cursor-pointer"
                                title="Remover grupo não utilizado do estudo"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="p-4 bg-slate-50 border border-dashed border-slate-300 rounded-xl text-center space-y-2">
                    <p className="text-slate-500 text-xs">Nenhum grupo cadastrado neste estudo ainda.</p>
                    <p className="text-[11px] text-slate-400">Escolha um modelo rápido abaixo ou crie novos grupos:</p>
                    <div className="flex flex-wrap justify-center gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => handleApplyGroupPreset('parallel')}
                        className="px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-700 hover:bg-slate-100 shadow-2xs cursor-pointer"
                      >
                        👥 Teste vs Controle
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApplyGroupPreset('split')}
                        className="px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-700 hover:bg-slate-100 shadow-2xs cursor-pointer"
                      >
                        👄 Boca Dividida
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApplyGroupPreset('three')}
                        className="px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-700 hover:bg-slate-100 shadow-2xs cursor-pointer"
                      >
                        📊 3 Grupos
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Seção 2: Criar Mais Grupos & Salvar no Estudo */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-700 text-xs">+ Criar mais grupos no estudo</span>
                  {savingStudyGroups && <span className="text-[10px] text-blue-600 animate-pulse font-medium">Salvando no estudo...</span>}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newGroupInputInModal}
                    onChange={(e) => setNewGroupInputInModal(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddNewStudyGroup(newGroupInputInModal);
                      }
                    }}
                    placeholder="Ex: Grupo C: Dose Alta ou Laser"
                    className="flex-1 px-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddNewStudyGroup(newGroupInputInModal)}
                    disabled={!newGroupInputInModal.trim() || savingStudyGroups}
                    className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold text-xs rounded-lg shadow-2xs transition cursor-pointer flex items-center gap-1 shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Adicionar</span>
                  </button>
                </div>
              </div>

              {/* Rodapé com Resumo Direto do Grupo e Botões de Ação */}
              <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                <div className="text-xs">
                  {allocatedGroupInput ? (
                    <span className="text-slate-600 flex items-center gap-1.5">
                      <span className="text-slate-500">Grupo selecionado:</span>
                      <strong className="px-2.5 py-0.5 rounded-lg bg-blue-100 text-blue-800 font-bold border border-blue-200">
                        {allocatedGroupInput}
                      </strong>
                    </span>
                  ) : (
                    <span className="text-amber-600 italic text-[11px]">Selecione um grupo acima</span>
                  )}
                </div>

                <div className="flex items-center space-x-2">
                  <button
                    type="button"
                    onClick={() => setShowAllocationModal(false)}
                    className="px-3.5 py-1.5 border border-slate-300 rounded-xl font-bold text-slate-600 hover:bg-slate-50 cursor-pointer text-xs transition"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={savingAllocation || !allocatedGroupInput.trim()}
                    className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-xs shadow-2xs transition disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
                  >
                    {savingAllocation ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>Salvando...</span>
                      </>
                    ) : (
                      <>
                        <Check className="w-4 h-4" />
                        <span>Salvar alocação</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Adicionar Pesquisador à Equipe */}
      {showAddMemberModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 border border-slate-200">
            <div className="flex items-center justify-between mb-1">
              <h3 className="text-lg font-bold text-slate-900">Adicionar pesquisador ao estudo</h3>
              <button
                type="button"
                onClick={() => setShowAddMemberModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500 mb-4">
              Vincule um pesquisador cadastrado na plataforma ao protocolo deste projeto.
            </p>

            {/* Alternância de Modo: Selecionar vs Digitar E-mail */}
            <div className="flex bg-slate-100 p-1 rounded-xl mb-4 border border-slate-200">
              <button
                type="button"
                onClick={() => setAddMemberMode('select')}
                className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-bold transition flex items-center justify-center space-x-1.5 cursor-pointer ${
                  addMemberMode === 'select'
                    ? 'bg-white text-blue-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Pesquisador cadastrado</span>
              </button>
              <button
                type="button"
                onClick={() => setAddMemberMode('manual')}
                className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-bold transition flex items-center justify-center space-x-1.5 cursor-pointer ${
                  addMemberMode === 'manual'
                    ? 'bg-white text-blue-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Digitar por e-mail</span>
              </button>
            </div>

            {memberError && (
              <div className="mb-4 p-3 bg-red-50 border-l-4 border-red-500 rounded-r text-xs text-red-700">
                {memberError}
              </div>
            )}

            <form onSubmit={handleAddMember} className="space-y-4 text-xs">
              {addMemberMode === 'select' ? (
                <div className="space-y-3">
                  <div>
                    <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Pesquisar pesquisador cadastrado
                    </label>
                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        placeholder="Buscar por nome ou e-mail..."
                        value={researcherSearchQuery}
                        onChange={(e) => setResearcherSearchQuery(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                        Pesquisadores disponíveis ({filteredAvailableResearchers.length})
                      </p>
                      {selectedResearcherId && (
                        <span className="text-[10px] text-blue-600 font-bold">1 selecionado</span>
                      )}
                    </div>

                    {loadingResearchers ? (
                      <div className="p-4 text-slate-400 text-center animate-pulse border border-slate-200 rounded-xl text-xs">
                        Carregando pesquisadores...
                      </div>
                    ) : availableResearchers.length === 0 ? (
                      <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 text-xs leading-relaxed">
                        Todos os pesquisadores cadastrados na plataforma já fazem parte deste estudo. Caso queira convidar um novo, alterne para a aba <strong>Digitar por E-mail</strong>.
                      </div>
                    ) : filteredAvailableResearchers.length === 0 ? (
                      <div className="p-4 text-center text-slate-400 border border-dashed border-slate-300 rounded-xl text-xs">
                        Nenhum pesquisador encontrado com &quot;{researcherSearchQuery}&quot;.
                      </div>
                    ) : (
                      <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                        {filteredAvailableResearchers.map((u) => {
                          const isSelected = selectedResearcherId === u.id;
                          return (
                            <div
                              key={u.id}
                              onClick={() => {
                                setSelectedResearcherId(u.id);
                                setNewMemberEmail(u.email);
                              }}
                              className={`p-2.5 rounded-xl border transition cursor-pointer flex items-center justify-between gap-2 ${
                                isSelected
                                  ? 'bg-blue-50 border-blue-400 ring-2 ring-blue-500/20 shadow-xs'
                                  : 'bg-white border-slate-200 hover:border-blue-300 hover:bg-slate-50'
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center text-xs shrink-0">
                                  {u.name.charAt(0).toUpperCase()}
                                </div>
                                <div className="min-w-0">
                                  <p className="font-bold text-slate-900 truncate text-xs">{u.name}</p>
                                  <p className="text-[11px] text-slate-500 truncate font-mono">{u.email}</p>
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                  u.role === 'ADMIN' ? 'bg-purple-100 text-purple-800' : 'bg-slate-100 text-slate-700'
                                }`}>
                                  {u.role === 'ADMIN' ? 'Admin' : 'Pesquisador'}
                                </span>
                                {isSelected && (
                                  <span className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center shadow-xs">
                                    <Check className="w-3 h-3" />
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                    E-mail do Pesquisador ou Aluno
                  </label>
                  <input
                    type="email"
                    required
                    value={newMemberEmail}
                    onChange={(e) => setNewMemberEmail(e.target.value)}
                    placeholder="exemplo@uepg.br"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Função no Projeto
                </label>
                <select
                  value={newMemberRole}
                  onChange={(e) => setNewMemberRole(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                >
                  <option value="COORDINATOR">Coordenador</option>
                  <option value="CO_ADVISOR">Co-orientador</option>
                  <option value="OPERATOR">Operador</option>
                  <option value="EVALUATOR">Avaliador</option>
                </select>
              </div>

              {/* Caixinha de Cegamento */}
              <div className="p-3.5 bg-purple-50 border border-purple-200 rounded-xl space-y-1">
                <label className="flex items-start space-x-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newMemberBlinded}
                    onChange={(e) => setNewMemberBlinded(e.target.checked)}
                    className="mt-0.5 w-4 h-4 text-purple-600 rounded border-slate-300 focus:ring-purple-500"
                  />
                  <div>
                    <span className="font-bold text-purple-900 block text-xs">
                      Pesquisador Cego
                    </span>
                    <span className="text-[11px] text-purple-700">
                      Oculta os grupos alocados deste membro no sistema para garantir o cegamento metodológico.
                    </span>
                  </div>
                </label>
              </div>

              <div className="flex justify-end space-x-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddMemberModal(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={addingMember || (addMemberMode === 'select' && (!selectedResearcherId || availableResearchers.length === 0)) || (addMemberMode === 'manual' && !newMemberEmail.trim())}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold shadow-sm transition disabled:opacity-50 cursor-pointer"
                >
                  {addingMember ? 'Adicionando...' : 'Adicionar à Equipe'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Ficha Clínica e Anamnese Específica do Estudo (Modular & Dinâmico) */}
      {showAnamnesisModal && currentAnamnesisPart && (() => {
        let templateConfig: AnamnesisConfig | null = null;
        if (project.anamnesisTemplate) {
          try {
            templateConfig = JSON.parse(project.anamnesisTemplate);
          } catch (e) {
            console.error('Erro ao ler template da anamnese:', e);
          }
        }

        const isConfigured = Boolean(templateConfig);

        const config: AnamnesisConfig = templateConfig ? {
          enableOdontogram: Boolean(templateConfig.enableOdontogram),
          odontogramScope: templateConfig.odontogramScope || 'full',
          enablePeriodontogram: Boolean(templateConfig.enablePeriodontogram),
          periodontogramFields: templateConfig.periodontogramFields || {
            bleedingOnProbing: true,
            visiblePlaque: true,
            probingDepth: false,
            gingivalRecession: true,
            furcationOrMobility: false,
          },
          questions: Array.isArray(templateConfig.questions) ? templateConfig.questions : [],
        } : {
          enableOdontogram: true,
          odontogramScope: 'full',
          enablePeriodontogram: false,
          periodontogramFields: {
            bleedingOnProbing: true,
            visiblePlaque: true,
            probingDepth: false,
            gingivalRecession: true,
            furcationOrMobility: false,
          },
          questions: [],
        };

        // Checar critérios de exclusão ativados pelas respostas atuais
        const activeExclusions = (config.questions || []).filter(
          (q) =>
            q.isCriterion &&
            q.disqualifyIf &&
            anamnesisData.answers[q.id]?.toLowerCase() === q.disqualifyIf.toLowerCase()
        );

        const teethList =
          config.odontogramScope === 'anterior'
            ? ['13', '12', '11', '21', '22', '23', '33', '32', '31', '41', '42', '43']
            : [
                '18', '17', '16', '15', '14', '13', '12', '11',
                '21', '22', '23', '24', '25', '26', '27', '28',
                '48', '47', '46', '45', '44', '43', '42', '41',
                '31', '32', '33', '34', '35', '36', '37', '38',
              ];

        const vitaShades = [
          'B1', 'A1', 'B2', 'D2', 'A2', 'C1', 'C2', 'D4',
          'A3', 'D3', 'B3', 'A3.5', 'B4', 'C3', 'A4', 'C4'
        ];

        const toothStatusLabels: Record<string, { label: string; bg: string; text: string; border: string }> = {
          HIGIDO: { label: 'Hígido', bg: 'bg-emerald-100', text: 'text-emerald-800', border: 'border-emerald-300' },
          RESTAURADO: { label: 'Restaurado', bg: 'bg-blue-100', text: 'text-blue-800', border: 'border-blue-300' },
          CARIE: { label: 'Cárie', bg: 'bg-red-100', text: 'text-red-800', border: 'border-red-300' },
          FACETA: { label: 'Prótese', bg: 'bg-amber-100', text: 'text-amber-900', border: 'border-amber-300' },
          AUSENTE: { label: 'Ausente', bg: 'bg-slate-200', text: 'text-slate-700', border: 'border-slate-300' },
        };

        const cycleToothStatus = (tooth: string) => {
          const current = anamnesisData.odontogram[tooth] || 'HIGIDO';
          const order = ['HIGIDO', 'RESTAURADO', 'CARIE', 'FACETA', 'AUSENTE'];
          const nextIdx = (order.indexOf(current) + 1) % order.length;
          setAnamnesisData({
            ...anamnesisData,
            odontogram: {
              ...anamnesisData.odontogram,
              [tooth]: order[nextIdx],
            },
          });
        };

        return (
          <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50 overflow-y-auto">
            <div className="bg-white rounded-2xl shadow-2xl max-w-6xl w-full p-4 sm:p-6 border border-slate-200 my-8 max-h-[92vh] overflow-y-auto">
              {/* Topo do Modal */}
              <div className="border-b border-slate-100 pb-4 mb-4 flex justify-between items-start">
                <div>
                  <div className="flex items-center space-x-2">
                    <span className="px-2.5 py-0.5 bg-blue-600 text-white text-xs font-bold rounded">
                      {currentAnamnesisPart.researchCode}
                    </span>
                    <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                      <Stethoscope className="w-5 h-5 text-blue-600" />
                      <span>Odontograma anatômico e ficha clínica</span>
                    </h2>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Paciente: <strong>{currentAnamnesisPart.patient.fullName}</strong> • Estudo: <em>{project.name}</em>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAnamnesisModal(false)}
                  className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {!isConfigured && (
                <div className="mb-4 bg-blue-50 border border-blue-200 p-3 rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
                  <div className="flex items-center space-x-2 text-blue-900">
                    <Sparkles className="w-4 h-4 text-blue-600 shrink-0" />
                    <span>O odontograma interativo está disponível para preenchimento. Para adicionar critérios de exclusão ou perguntas adicionais a este estudo, personalize a ficha.</span>
                  </div>
                  <Link
                    href={`/anamnese?projectId=${project.id}`}
                    className="px-3 py-1 bg-white hover:bg-blue-100 text-blue-700 border border-blue-300 rounded-lg font-bold shrink-0 transition"
                  >
                    Personalizar Ficha
                  </Link>
                </div>
              )}

              <form onSubmit={handleSaveAnamnesis} className="space-y-6 text-xs">
                {/* Alerta de Critério de Inelegibilidade */}
                {activeExclusions.length > 0 && (
                  <div className="bg-red-50 border-l-4 border-red-500 p-4 rounded-r-xl">
                    <div className="flex items-start">
                      <AlertTriangle className="w-4 h-4 text-red-500 mr-2 shrink-0 mt-0.5" />
                      <div>
                        <h4 className="text-xs font-bold text-red-900 uppercase tracking-wider">
                          Critério de Inelegibilidade Violado ({activeExclusions.length})
                        </h4>
                        <ul className="text-xs text-red-700 mt-1 list-disc list-inside space-y-0.5">
                          {activeExclusions.map((q) => (
                            <li key={q.id}>
                              <strong>{q.title}</strong>: Resposta marcada indica inelegibilidade ({anamnesisData.answers[q.id]?.toUpperCase()}).
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>
                )}

                {/* Módulo: Queixa Principal & Alergias Específicas deste Estudo (Isolamento de Dados Clínicos) */}
                <div className="bg-slate-50 border border-slate-200 p-4 rounded-2xl space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-slate-800 text-xs uppercase tracking-wider flex items-center gap-1.5">
                      <FileText className="w-4 h-4 text-blue-600" />
                      <span>Queixa principal e alergias (específicas deste estudo)</span>
                    </h4>
                    <span className="text-[10px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full font-bold">
                      Isolado por Estudo
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Estes dados são gravados exclusivamente na ficha deste protocolo clínico e não afetam outras pesquisas onde o paciente participe.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-slate-700 font-semibold mb-1">Queixa principal relatada no estudo</label>
                      <input
                        type="text"
                        value={anamnesisData.chiefComplaint || ''}
                        onChange={(e) => setAnamnesisData({ ...anamnesisData, chiefComplaint: e.target.value })}
                        placeholder="Ex: Quer clarear os dentes para formatura"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-700 font-semibold mb-1">Alergias relatadas no estudo</label>
                      <input
                        type="text"
                        value={anamnesisData.allergies || ''}
                        onChange={(e) => setAnamnesisData({ ...anamnesisData, allergies: e.target.value })}
                        placeholder="Ex: Nenhuma ou Alergia a Penicilina / Látex"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* 1. MÓDULO ODONTOGRAMA COM ILUSTRAÇÃO ANATÔMICA (SE HABILITADO) */}
                {config.enableOdontogram && (
                  <div className="bg-slate-50 border border-slate-200 p-4 rounded-2xl space-y-3">
                    <div className="flex flex-wrap justify-between items-center gap-2">
                      <div>
                        <h4 className="font-bold text-slate-800 text-sm flex items-center">
                          <Stethoscope className="w-4 h-4 text-indigo-600 mr-2 inline" />
                          <span>Mapeamento anatômico dental (odontograma clínico)</span>
                        </h4>
                        <p className="text-[11px] text-slate-500">
                          Escopo: {config.odontogramScope === 'anterior' ? 'Dentes Anteriores (13 a 23 e 33 a 43)' : 'Arcada Completa'} • Clique no dente para alterar o status
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => setShowToothSelectorModal(true)}
                        className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs transition flex items-center space-x-1.5 cursor-pointer"
                      >
                        <Search className="w-3.5 h-3.5" />
                        <span>Abrir seletor de elementos</span>
                      </button>
                    </div>

                    {/* Componente Gráfico com Desenhos Anatômicos dos Dentes */}
                    <OdontogramChart
                      mode="clinical_status"
                      statusMap={anamnesisData.odontogram as Record<string, ToothStatus>}
                      scope={config.odontogramScope || 'full'}
                      allowDeciduous={true}
                      onChangeStatus={(tooth, newStatus) => {
                        setAnamnesisData((prev) => ({
                          ...prev,
                          odontogram: {
                            ...prev.odontogram,
                            [tooth]: newStatus,
                          },
                        }));
                      }}
                    />
                  </div>
                )}

                {/* 2. MÓDULO PERIOGRAMA (SE HABILITADO) */}
                {config.enablePeriodontogram && (
                  <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl space-y-3">
                    <h4 className="font-bold text-slate-800 text-sm flex items-center">
                      <Stethoscope className="w-4 h-4 text-blue-600 mr-2 inline" />
                      <span>Exame periodontal (periograma)</span>
                    </h4>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {config.periodontogramFields.bleedingOnProbing && (
                        <div className="bg-white p-3 rounded-lg border border-slate-200">
                          <label className="block text-slate-700 font-bold mb-1">
                            Sangramento à Sondagem (SS / BOP):
                          </label>
                          <select
                            value={anamnesisData.periodontogram.bleedingOnProbing || '0-10%'}
                            onChange={(e) =>
                              setAnamnesisData({
                                ...anamnesisData,
                                periodontogram: {
                                  ...anamnesisData.periodontogram,
                                  bleedingOnProbing: e.target.value,
                                },
                              })
                            }
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs bg-white"
                          >
                            <option value="0-10%">0 - 10% (Baixo Risco / Saudável)</option>
                            <option value="10-25%">10 - 25% (Gengivite Leve a Moderada)</option>
                            <option value=">25%">&gt; 25% (Gengivite Generalizada / Risco Elevado)</option>
                          </select>
                        </div>
                      )}

                      {config.periodontogramFields.visiblePlaque && (
                        <div className="bg-white p-3 rounded-lg border border-slate-200">
                          <label className="block text-slate-700 font-bold mb-1">
                            Índice de Placa Visível (IPV):
                          </label>
                          <select
                            value={anamnesisData.periodontogram.visiblePlaque || '< 20%'}
                            onChange={(e) =>
                              setAnamnesisData({
                                ...anamnesisData,
                                periodontogram: {
                                  ...anamnesisData.periodontogram,
                                  visiblePlaque: e.target.value,
                                },
                              })
                            }
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs bg-white"
                          >
                            <option value="< 20%">&lt; 20% (Biofilme Controlado / Adequado)</option>
                            <option value="20-50%">20 - 50% (Biofilme Moderado)</option>
                            <option value="> 50%">&gt; 50% (Higiene Insuficiente / Biofilme Alto)</option>
                          </select>
                        </div>
                      )}

                      {config.periodontogramFields.probingDepth && (
                        <div className="bg-white p-3 rounded-lg border border-slate-200">
                          <label className="block text-slate-700 font-bold mb-1">
                            Profundidade de Sondagem (PS):
                          </label>
                          <select
                            value={anamnesisData.periodontogram.probingDepth || '≤ 3mm'}
                            onChange={(e) =>
                              setAnamnesisData({
                                ...anamnesisData,
                                periodontogram: {
                                  ...anamnesisData.periodontogram,
                                  probingDepth: e.target.value,
                                },
                              })
                            }
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs bg-white"
                          >
                            <option value="≤ 3mm">≤ 3mm (Profundidade Fisiológica Normal)</option>
                            <option value="> 3mm">&gt; 3mm (Presença de Bolsa Periodontal Patológica)</option>
                          </select>
                        </div>
                      )}

                      {config.periodontogramFields.gingivalRecession && (
                        <div className="bg-white p-3 rounded-lg border border-slate-200">
                          <label className="block text-slate-700 font-bold mb-1">
                            Recessão Gengival / Lesão Cervical:
                          </label>
                          <select
                            value={anamnesisData.periodontogram.gingivalRecession || 'Ausente'}
                            onChange={(e) =>
                              setAnamnesisData({
                                ...anamnesisData,
                                periodontogram: {
                                  ...anamnesisData.periodontogram,
                                  gingivalRecession: e.target.value,
                                },
                              })
                            }
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs bg-white"
                          >
                            <option value="Ausente">Ausente (Sem exposição radicular)</option>
                            <option value="Presente sem sensibilidade">Presente sem sensibilidade</option>
                            <option value="Presente com sensibilidade">Presente com sensibilidade dentinária</option>
                          </select>
                        </div>
                      )}

                      {config.periodontogramFields.furcationOrMobility && (
                        <div className="bg-white p-3 rounded-lg border border-slate-200 sm:col-span-2">
                          <label className="block text-slate-700 font-bold mb-1">
                            Envolvimento de Furca & Mobilidade:
                          </label>
                          <select
                            value={anamnesisData.periodontogram.furcationOrMobility || 'Ausente'}
                            onChange={(e) =>
                              setAnamnesisData({
                                ...anamnesisData,
                                periodontogram: {
                                  ...anamnesisData.periodontogram,
                                  furcationOrMobility: e.target.value,
                                },
                              })
                            }
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs bg-white"
                          >
                            <option value="Ausente">Ausente (Grau 0 - Fisiológico)</option>
                            <option value="Grau 1 (Leve)">Grau 1 (Mobilidade Leve)</option>
                            <option value="Grau 2 ou 3 (Patológica)">Grau 2 ou 3 (Mobilidade Patológica Avançada)</option>
                          </select>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* 3. MÓDULO DE PERGUNTAS E CRITÉRIOS DE ELEGIBILIDADE */}
                {config.questions && config.questions.length > 0 && (
                  <div className="space-y-3">
                    <h4 className="font-bold text-slate-800 text-sm flex items-center">
                      <ClipboardList className="w-4 h-4 text-slate-700 mr-2 inline" />
                      <span>Perguntas de anamnese e elegibilidade</span>
                    </h4>

                    <div className="space-y-3">
                      {config.questions.map((q) => {
                        const currentVal = anamnesisData.answers[q.id] || '';
                        const isViolating =
                          q.isCriterion &&
                          q.disqualifyIf &&
                          currentVal.toLowerCase() === q.disqualifyIf.toLowerCase();

                        return (
                          <div
                            key={q.id}
                            className={`p-3.5 rounded-xl border transition ${
                              isViolating
                                ? 'bg-red-50/70 border-red-300'
                                : 'bg-white border-slate-200'
                            }`}
                          >
                            <div className="flex justify-between items-start mb-2 gap-2">
                              <div>
                                <span className="text-slate-800 font-bold">{q.title}</span>
                                {q.required && <span className="text-red-500 ml-1">*</span>}
                              </div>
                              {q.isCriterion && (
                                <span className="px-2 py-0.5 bg-amber-100 text-amber-800 text-[10px] font-bold rounded shrink-0">
                                  Critério de Exclusão ({q.disqualifyIf?.toUpperCase()})
                                </span>
                              )}
                            </div>

                            {/* Renderização por Tipo */}
                            {q.type === 'boolean' && (
                              <div className="flex space-x-4 pt-1">
                                <label className="flex items-center space-x-1.5 cursor-pointer">
                                  <input
                                    type="radio"
                                    name={`question_${q.id}`}
                                    value="sim"
                                    checked={currentVal === 'sim'}
                                    onChange={() =>
                                      setAnamnesisData({
                                        ...anamnesisData,
                                        answers: { ...anamnesisData.answers, [q.id]: 'sim' },
                                      })
                                    }
                                  />
                                  <span className="font-bold text-slate-700">Sim</span>
                                </label>

                                <label className="flex items-center space-x-1.5 cursor-pointer">
                                  <input
                                    type="radio"
                                    name={`question_${q.id}`}
                                    value="nao"
                                    checked={currentVal === 'nao'}
                                    onChange={() =>
                                      setAnamnesisData({
                                        ...anamnesisData,
                                        answers: { ...anamnesisData.answers, [q.id]: 'nao' },
                                      })
                                    }
                                  />
                                  <span className="font-bold text-slate-700">Não</span>
                                </label>
                              </div>
                            )}

                            {q.type === 'vita_shade' && (
                              <div className="pt-1">
                                <select
                                  value={currentVal || 'A2'}
                                  onChange={(e) =>
                                    setAnamnesisData({
                                      ...anamnesisData,
                                      answers: { ...anamnesisData.answers, [q.id]: e.target.value },
                                    })
                                  }
                                  className="w-full sm:w-64 px-3 py-1.5 border border-slate-300 rounded text-xs bg-white font-bold text-slate-800"
                                >
                                  {vitaShades.map((shade) => (
                                    <option key={shade} value={shade}>
                                      Tom {shade} (Escala Vita Classical)
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}

                            {q.type === 'sensitivity_scale' && (
                              <div className="pt-2 p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                                <div className="flex justify-between items-center text-xs">
                                  <span className="text-slate-500 font-semibold">Nível Indicado:</span>
                                  <span className="font-mono font-bold text-blue-700 text-sm">
                                    {Number(currentVal || 0).toFixed(1)} / 10
                                  </span>
                                </div>
                                <input
                                  type="range"
                                  min="0"
                                  max="10"
                                  step="0.1"
                                  value={currentVal || '0'}
                                  onChange={(e) =>
                                    setAnamnesisData({
                                      ...anamnesisData,
                                      answers: { ...anamnesisData.answers, [q.id]: parseFloat(parseFloat(e.target.value).toFixed(1)).toString() },
                                    })
                                  }
                                  className="w-full h-2.5 bg-gradient-to-r from-emerald-400 via-amber-400 to-red-500 rounded-lg appearance-none cursor-pointer accent-blue-600 focus:outline-none"
                                />
                                <div className="flex justify-between text-[10px] font-bold text-slate-400">
                                  <span>0.0 - Sem dor ou sensibilidade</span>
                                  <span>5.0 - Moderada</span>
                                  <span>10.0 - Dor intensa / pior dor possível</span>
                                </div>
                              </div>
                            )}

                          {q.type === 'text' && (
                            <input
                              type="text"
                              value={currentVal}
                              onChange={(e) =>
                                setAnamnesisData({
                                  ...anamnesisData,
                                  answers: { ...anamnesisData.answers, [q.id]: e.target.value },
                                })
                              }
                              placeholder="Digite a resposta ou observações..."
                              className="w-full px-3 py-1.5 border border-slate-300 rounded text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                            />
                          )}

                          {q.type === 'number' && (
                            <input
                              type="number"
                              value={currentVal}
                              onChange={(e) =>
                                setAnamnesisData({
                                  ...anamnesisData,
                                  answers: { ...anamnesisData.answers, [q.id]: e.target.value },
                                })
                              }
                              className="w-32 px-3 py-1.5 border border-slate-300 rounded text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Anotações Gerais do Examinador */}
              <div>
                <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Parecer do examinador / observações adicionais:
                </label>
                <textarea
                  rows={3}
                  value={anamnesisData.clinicalNotes}
                  onChange={(e) =>
                    setAnamnesisData({ ...anamnesisData, clinicalNotes: e.target.value })
                  }
                  placeholder="Registre impressões clínicas relevantes do exame..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              {/* Botões do Rodapé */}
              <div className="flex justify-end space-x-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAnamnesisModal(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-bold text-slate-600 hover:bg-slate-50"
                >
                  Fechar
                </button>
                <button
                  type="submit"
                  disabled={savingAnamnesis}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold shadow-sm transition disabled:opacity-50 flex items-center space-x-1.5"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{savingAnamnesis ? 'Salvando ficha...' : 'Salvar ficha clínica'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      );
    })()}

      {/* Modal Interativo de Seleção de Elementos (ToothSelectorModal) */}
      <ToothSelectorModal
        isOpen={showToothSelectorModal}
        onClose={() => setShowToothSelectorModal(false)}
        title="Selecione os elementos"
        subtitle={
          currentAnamnesisPart
            ? `Paciente: ${currentAnamnesisPart.patient.fullName} • ${project?.name || ''}`
            : 'Mapeamento Dentário Anátomo-Clínico'
        }
        mode="clinical_status"
        initialStatusMap={anamnesisData.odontogram as Record<string, ToothStatus>}
        onConfirmStatus={(newStatusMap) => {
          setAnamnesisData((prev) => ({
            ...prev,
            odontogram: newStatusMap,
          }));
        }}
      />

      {/* Modal de Exclusão Obrigatória com Motivo */}
      {showRejectModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 border border-slate-200">
            <h3 className="text-lg font-bold text-slate-900">Excluir paciente da pesquisa</h3>
            <p className="text-xs text-slate-500 mt-2">
              Você está excluindo <strong>{selectedParticipant?.patient.fullName}</strong>. Conforme o protocolo do Comitê de Ética, o motivo é obrigatório para as estatísticas de exclusão.
            </p>

            <div className="mt-4">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                Motivo da Exclusão
              </label>
              <textarea 
                value={exclusionReason}
                onChange={(e) => setExclusionReason(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-3 text-sm focus:ring-2 focus:ring-red-500 focus:outline-none" 
                rows={3} 
                placeholder="Ex: Alergia a peróxidos, uso de medicação incompatível, recessão gengival severa..."
              />
            </div>

            <div className="mt-6 flex justify-end space-x-3">
              <button 
                onClick={() => setShowRejectModal(false)}
                className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-bold text-slate-600 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button 
                onClick={handleConfirmReject}
                disabled={!exclusionReason.trim()}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-bold transition disabled:opacity-50"
              >
                Confirmar Exclusão
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Cadastro / Seleção de Paciente no Estudo */}
      {showNewPatientModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-xl w-full p-6 border border-slate-200 my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-1">
              <h2 className="text-xl font-bold text-slate-900">Adicionar paciente ao estudo</h2>
              <button
                type="button"
                onClick={() => setShowNewPatientModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500 mb-4">
              Selecione um paciente já cadastrado no sistema ou cadastre um novo voluntário.
            </p>

            {/* Alternância de Modo: Selecionar Já Cadastrado vs Cadastrar Novo */}
            <div className="flex bg-slate-100 p-1 rounded-xl mb-5 border border-slate-200">
              <button
                type="button"
                onClick={() => setPatientModalMode('select')}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition flex items-center justify-center space-x-2 cursor-pointer ${
                  patientModalMode === 'select'
                    ? 'bg-white text-blue-700 shadow-2xs font-extrabold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <UserCheck className="w-4 h-4" />
                <span>Selecionar já cadastrado</span>
              </button>

              <button
                type="button"
                onClick={() => setPatientModalMode('new')}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition flex items-center justify-center space-x-2 cursor-pointer ${
                  patientModalMode === 'new'
                    ? 'bg-white text-blue-700 shadow-2xs font-extrabold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Plus className="w-4 h-4" />
                <span>Cadastrar novo paciente</span>
              </button>
            </div>

            <form onSubmit={handleSaveNewPatient} className="space-y-4 text-xs">
              {patientModalMode === 'select' ? (
                <div className="space-y-4">
                  <div>
                    <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Pesquisar paciente cadastrado
                    </label>
                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                      <input
                        type="text"
                        placeholder="Buscar por nome, CPF ou WhatsApp..."
                        value={patientSearchQuery}
                        onChange={(e) => setPatientSearchQuery(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Lista de Pacientes Encontrados */}
                  <div>
                    <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">
                      Resultados ({filteredExistingPatients.length})
                    </p>

                    {loadingExistingPatients ? (
                      <div className="p-6 text-center text-slate-400 border border-slate-200 rounded-xl animate-pulse">
                        Carregando lista de pacientes...
                      </div>
                    ) : filteredExistingPatients.length === 0 ? (
                      <div className="p-6 text-center text-slate-400 border border-dashed border-slate-300 rounded-xl">
                        <Users className="w-8 h-8 mx-auto text-slate-300 mb-1" />
                        <p className="text-xs font-semibold text-slate-600">Nenhum paciente encontrado com esses dados.</p>
                        <p className="text-[11px] text-slate-400 mt-1">
                          Você pode alternar para a aba <strong>"Cadastrar novo paciente"</strong> acima.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                        {filteredExistingPatients.map((p) => {
                          const alreadyIn = (project?.participants || []).some(
                            (part: any) => part.patientId === p.id || part.patient?.id === p.id
                          );
                          const isSelected = selectedPatientId === p.id;
                          const otherProjects = (p.participations || []).filter(
                            (part: any) => part.projectId !== project?.id
                          );

                          return (
                            <div
                              key={p.id}
                              onClick={() => {
                                if (!alreadyIn) {
                                  setSelectedPatientId(p.id);
                                  setSelectedPatientAdmissionData({
                                    chiefComplaint: p.chiefComplaint || '',
                                    allergies: p.allergies || '',
                                  });
                                }
                              }}
                              className={`p-3 rounded-xl border transition ${
                                alreadyIn
                                  ? 'bg-slate-50 border-slate-200 opacity-60 cursor-not-allowed'
                                  : isSelected
                                  ? 'bg-blue-50/80 border-blue-400 ring-2 ring-blue-500/20 shadow-xs cursor-pointer'
                                  : 'bg-white border-slate-200 hover:border-blue-300 hover:bg-slate-50/60 cursor-pointer'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <div className="flex items-center gap-2">
                                    <h4 className="font-bold text-slate-900 text-sm">{p.fullName}</h4>
                                    {isSelected && (
                                      <span className="px-1.5 py-0.2 bg-blue-600 text-white rounded text-[10px] font-bold inline-flex items-center gap-0.5">
                                        <Check className="w-3 h-3" /> Selecionado
                                      </span>
                                    )}
                                    {alreadyIn && (
                                      <span className="px-2 py-0.5 bg-amber-100 text-amber-800 rounded text-[10px] font-bold">
                                        Já inscrito neste estudo
                                      </span>
                                    )}
                                  </div>

                                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-500 text-[11px] mt-1 font-mono">
                                    <span>CPF: {p.cpf}</span>
                                    <span>•</span>
                                    <span>Tel: {p.phoneWhatsApp}</span>
                                    {p.biologicalSex && (
                                      <>
                                        <span>•</span>
                                        <span className="font-sans">{p.biologicalSex}</span>
                                      </>
                                    )}
                                  </div>

                                  {otherProjects.length > 0 && (
                                    <p className="text-[10px] text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded mt-1.5 inline-block">
                                      Participa de outro estudo: {otherProjects.map((op: any) => op.project?.name || 'Pesquisa').join(', ')}
                                    </p>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Informações da Admissão neste Estudo */}
                  {selectedPatient && (
                    <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                      <h4 className="font-bold text-slate-800 text-xs">
                        Dados de Admissão no Estudo para <strong>{selectedPatient.fullName}</strong>
                      </h4>
                      <ClinicalTriageFields
                        chiefComplaint={selectedPatientAdmissionData.chiefComplaint}
                        onChiefComplaintChange={(val) =>
                          setSelectedPatientAdmissionData({
                            ...selectedPatientAdmissionData,
                            chiefComplaint: val,
                          })
                        }
                        allergies={selectedPatientAdmissionData.allergies}
                        onAllergiesChange={(val) =>
                          setSelectedPatientAdmissionData({
                            ...selectedPatientAdmissionData,
                            allergies: val,
                          })
                        }
                      />
                    </div>
                  )}
                </div>
              ) : (
                /* Modo Cadastrar Novo Paciente */
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">Nome Completo</label>
                      <input
                        type="text"
                        required={patientModalMode === 'new'}
                        value={newPatientData.fullName}
                        onChange={(e) => setNewPatientData({ ...newPatientData, fullName: e.target.value })}
                        placeholder="Nome do paciente"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">CPF</label>
                      <input
                        type="text"
                        required={patientModalMode === 'new'}
                        value={newPatientData.cpf}
                        onChange={(e) => setNewPatientData({ ...newPatientData, cpf: e.target.value })}
                        placeholder="000.000.000-00"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">WhatsApp</label>
                      <input
                        type="text"
                        required={patientModalMode === 'new'}
                        value={newPatientData.phoneWhatsApp}
                        onChange={(e) => setNewPatientData({ ...newPatientData, phoneWhatsApp: e.target.value })}
                        placeholder="(42) 99999-9999"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">Data Nascimento</label>
                      <input
                        type="date"
                        required={patientModalMode === 'new'}
                        value={newPatientData.dateOfBirth}
                        onChange={(e) => setNewPatientData({ ...newPatientData, dateOfBirth: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">Sexo Biológico</label>
                      <select
                        value={newPatientData.biologicalSex}
                        onChange={(e) => setNewPatientData({ ...newPatientData, biologicalSex: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                      >
                        <option value="Feminino">Feminino</option>
                        <option value="Masculino">Masculino</option>
                        <option value="Outro">Outro</option>
                      </select>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100">
                    <h4 className="font-bold text-slate-800 text-sm mb-3">Dados Iniciais de Triagem</h4>
                    <ClinicalTriageFields
                      chiefComplaint={newPatientData.chiefComplaint}
                      onChiefComplaintChange={(val) =>
                        setNewPatientData({ ...newPatientData, chiefComplaint: val })
                      }
                      allergies={newPatientData.allergies}
                      onAllergiesChange={(val) =>
                        setNewPatientData({ ...newPatientData, allergies: val })
                      }
                    />
                  </div>
                </div>
              )}

              {/* Grupo de Randomização / Alocação Inicial */}
              <div className="p-3 bg-indigo-50/60 border border-indigo-200 rounded-xl space-y-1.5">
                <label className="block text-xs font-bold text-indigo-900 flex items-center gap-1.5">
                  <Shuffle className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Grupo de randomização / alocação inicial (opcional)</span>
                </label>
                <RandomizationGroupSelector
                  value={selectedAdmissionGroup}
                  onChange={setSelectedAdmissionGroup}
                  availableGroups={availableStudyGroups}
                />
                <p className="text-[10px] text-indigo-700">
                  {availableStudyGroups.length > 0
                    ? 'Você pode selecionar um grupo existente ou alocar o paciente a qualquer momento pela tabela.'
                    : 'Nenhum grupo cadastrado no estudo ainda. Você poderá criar e salvar grupos na tabela de participantes.'}
                </p>
              </div>

              {/* Opção para abrir a Ficha Clínica imediatamente */}
              <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl flex items-center space-x-2">
                <input
                  type="checkbox"
                  id="openAnamnesisCheck"
                  checked={openAnamnesisAfterCreate}
                  onChange={(e) => setOpenAnamnesisAfterCreate(e.target.checked)}
                  className="w-4 h-4 text-blue-600 rounded cursor-pointer"
                />
                <label htmlFor="openAnamnesisCheck" className="text-xs text-blue-900 font-semibold cursor-pointer">
                  Abrir a ficha clínica e anamnese do projeto imediatamente após salvar
                </label>
              </div>

              <div className="flex justify-end space-x-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowNewPatientModal(false)}
                  disabled={savingPatient}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingPatient || (patientModalMode === 'select' && !selectedPatientId)}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg font-bold shadow-sm transition flex items-center gap-2 cursor-pointer"
                >
                  {savingPatient ? (
                    <>
                      <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                      <span>Salvando...</span>
                    </>
                  ) : patientModalMode === 'select' ? (
                    'Vincular paciente ao estudo'
                  ) : (
                    'Salvar e vincular novo paciente'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Edição de Dados Cadastrais do Paciente (Audit Trail GCP / ICH E6) */}
      {showEditPatientModal && editingParticipant && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl max-w-xl w-full p-6 sm:p-7 border border-slate-200 my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-5">
              <div className="flex items-center space-x-3">
                <div className="p-2.5 bg-blue-100 text-blue-700 rounded-2xl">
                  <Edit className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900">
                    Alteração de dados cadastrais do paciente
                  </h3>
                  <p className="text-xs text-slate-500">
                    Código: <strong className="font-mono text-blue-700">{editingParticipant.researchCode}</strong> • Prontuário Central Global
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowEditPatientModal(false);
                  setEditingParticipant(null);
                }}
                className="p-2 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Banner de Rastreabilidade Regulatória */}
            <div className="mb-5 p-3.5 bg-indigo-50/70 border border-indigo-200 rounded-2xl text-xs text-indigo-900 flex items-start space-x-2.5">
              <ShieldCheck className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                <strong>Conformidade ética e regulatória (GCP / ICH E6 e 21 CFR Part 11):</strong>
                <p className="text-indigo-800 text-[11px] mt-0.5">
                  Cada campo alterado será gravado com valor anterior, novo valor, identificação do pesquisador, endereço IP e data/hora oficial na Trilha de Auditoria.
                </p>
              </div>
            </div>

            <form onSubmit={handleSaveEditPatient} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Nome Completo *
                  </label>
                  <input
                    type="text"
                    required
                    value={editPatientData.fullName}
                    onChange={(e) => setEditPatientData({ ...editPatientData, fullName: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                    CPF *
                  </label>
                  <input
                    type="text"
                    required
                    value={editPatientData.cpf}
                    onChange={(e) => setEditPatientData({ ...editPatientData, cpf: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                    WhatsApp / Telefone *
                  </label>
                  <input
                    type="text"
                    required
                    value={editPatientData.phoneWhatsApp}
                    onChange={(e) => setEditPatientData({ ...editPatientData, phoneWhatsApp: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Data de Nascimento *
                  </label>
                  <input
                    type="date"
                    required
                    value={editPatientData.dateOfBirth}
                    onChange={(e) => setEditPatientData({ ...editPatientData, dateOfBirth: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Sexo Biológico *
                  </label>
                  <select
                    value={editPatientData.biologicalSex}
                    onChange={(e) => setEditPatientData({ ...editPatientData, biologicalSex: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  >
                    <option value="Feminino">Feminino</option>
                    <option value="Masculino">Masculino</option>
                    <option value="Outro">Outro</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                    E-mail
                  </label>
                  <input
                    type="email"
                    value={editPatientData.email}
                    onChange={(e) => setEditPatientData({ ...editPatientData, email: e.target.value })}
                    placeholder="email@exemplo.com"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Endereço
                  </label>
                  <input
                    type="text"
                    value={editPatientData.address}
                    onChange={(e) => setEditPatientData({ ...editPatientData, address: e.target.value })}
                    placeholder="Rua, Número, Bairro, Cidade"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Comorbidades
                  </label>
                  <input
                    type="text"
                    value={editPatientData.comorbidities}
                    onChange={(e) => setEditPatientData({ ...editPatientData, comorbidities: e.target.value })}
                    placeholder="Ex: Nenhuma, Hipertensão, Diabetes"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Alergias Prévias
                  </label>
                  <input
                    type="text"
                    value={editPatientData.allergies}
                    onChange={(e) => setEditPatientData({ ...editPatientData, allergies: e.target.value })}
                    placeholder="Ex: Alergia a Dipirona, Nenhuma"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Medicamentos de Uso Contínuo
                  </label>
                  <input
                    type="text"
                    value={editPatientData.medications}
                    onChange={(e) => setEditPatientData({ ...editPatientData, medications: e.target.value })}
                    placeholder="Ex: Anticoncepcional, Anti-hipertensivo"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Queixa Principal
                  </label>
                  <input
                    type="text"
                    value={editPatientData.chiefComplaint}
                    onChange={(e) => setEditPatientData({ ...editPatientData, chiefComplaint: e.target.value })}
                    placeholder="Motivo da busca pelo tratamento"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Justificativa Obrigatória para a Trilha de Auditoria (GCP / ICH E6) */}
              <div className="p-4 bg-amber-50/70 border border-amber-300 rounded-2xl space-y-1.5">
                <label className="block font-bold text-amber-950 uppercase tracking-wider">
                  Justificativa da Alteração Cadastral (Obrigatório - Trilha de Auditoria GCP) *
                </label>
                <textarea
                  rows={3}
                  required
                  value={editPatientReason}
                  onChange={(e) => setEditPatientReason(e.target.value)}
                  placeholder="Descreva detalhadamente o motivo desta alteração: ex. Correção da data de nascimento para 1998-05-14 conforme conferência de RG na consulta presencial..."
                  className="w-full px-3 py-2 border border-amber-300 rounded-xl text-xs bg-white text-slate-900 focus:ring-2 focus:ring-amber-500 focus:outline-none placeholder:text-slate-400"
                />
                <p className="text-[10px] text-amber-800">
                  A justificativa é exigida pelas normas de Boas Práticas Clínicas e ficará permanentemente registrada no log de auditoria.
                </p>
              </div>

              <div className="flex justify-end space-x-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setShowEditPatientModal(false);
                    setEditingParticipant(null);
                  }}
                  disabled={savingPatientEdit}
                  className="px-4 py-2.5 border border-slate-300 rounded-xl font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50 transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingPatientEdit || !editPatientReason.trim()}
                  className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-md transition disabled:opacity-50 flex items-center space-x-1.5"
                >
                  {savingPatientEdit ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Salvando Alterações...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Salvar e Registrar na Auditoria</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Linha do Tempo & Sessões Longitudinais */}
      {showTimelineModal && timelineParticipant && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full p-6 border border-slate-200 my-8 max-h-[90vh] overflow-y-auto">
            {/* Header */}
            <div className="border-b border-slate-100 pb-4 mb-6 flex justify-between items-start">
              <div>
                <div className="flex items-center space-x-2">
                  <span className="px-2.5 py-0.5 bg-blue-600 text-white text-xs font-bold rounded">
                    {timelineParticipant.researchCode}
                  </span>
                  <h3 className="text-lg font-bold text-slate-900">
                    Linha do Tempo Clínica (Ensaio Clínico)
                  </h3>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Paciente: <strong>{timelineParticipant.patient.fullName}</strong> • Grupo:{' '}
                  <span className="font-semibold text-slate-700">
                    {project.isBlinded ? (
                      <span className="inline-flex items-center gap-1 text-slate-600">
                        <Lock className="w-3 h-3 text-slate-500" /> Oculto (Avaliador Cego)
                      </span>
                    ) : (
                      timelineParticipant.group || 'Aguardando'
                    )}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowTimelineModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Timeline Steps */}
            <div className="space-y-4">
              {(() => {
                const participantWindows = calculateSessionWindows(timelineParticipant, studyProtocol);

                return studyProtocol.sessions.map((sess) => {
                  const sNum = sess.sessionNumber;
                  const sessionInfo = SESSION_DEFINITIONS[sNum];
                  const session = timelineParticipant.sessions?.find((s) => s.sessionNumber === sNum);
                  const isCompleted = Boolean(session);
                  const winStatus = participantWindows.sessions[sNum];
                  const peakPain = isCompleted
                    ? Math.max(
                        session?.painScore0h || 0,
                        session?.painScore1h || 0,
                        session?.painScore24h || 0,
                        session?.painScore48h || 0
                      )
                    : 0;

                  const titleText = sess.name || sessionInfo?.title || `Sessão ${sNum}`;
                  const subtitleText = sessionInfo?.subtitle || (sess.daysFromPrevious > 0 ? `Intervalo de ${sess.daysFromPrevious} dias da etapa anterior` : 'Atendimento Inicial');

                  return (
                    <div
                      key={sNum}
                      className={`p-4 rounded-xl border transition ${
                        isCompleted
                          ? 'bg-emerald-50/40 border-emerald-200'
                          : winStatus?.pendingStatus === 'OVERDUE'
                          ? 'bg-red-50/30 border-red-200 hover:border-red-300'
                          : winStatus?.pendingStatus === 'DUE_NOW'
                          ? 'bg-amber-50/30 border-amber-300 hover:border-amber-400'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                        <div className="flex items-start space-x-3">
                          <div
                            className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-black shrink-0 ${
                              isCompleted
                                ? 'bg-emerald-600 text-white'
                                : winStatus?.pendingStatus === 'OVERDUE'
                                ? 'bg-red-600 text-white animate-pulse'
                                : winStatus?.pendingStatus === 'DUE_NOW'
                                ? 'bg-amber-500 text-white'
                                : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {isCompleted ? <Check className="w-4 h-4" /> : sNum}
                          </div>
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <h4 className="font-bold text-slate-900 text-sm">{titleText}</h4>
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                  isCompleted
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-slate-100 text-slate-500'
                                }`}
                              >
                                {isCompleted ? 'Concluída' : 'Pendente'}
                              </span>
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200 inline-flex items-center gap-1">
                                <Clock className="w-2.5 h-2.5" />
                                {sess.durationMinutes} min
                              </span>
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                                {sess.type === 'CLINICAL' ? 'Intervenção' : sess.type === 'EVALUATION' ? 'Avaliação' : 'Acompanhamento'}
                              </span>

                              {/* Badges de Auditoria de Janela Clínica */}
                              {isCompleted && winStatus && (
                                winStatus.completedStatus === 'ON_TIME' ? (
                                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 inline-flex items-center gap-1">
                                    <CheckCircle2 className="w-3 h-3 text-emerald-700" /> No Prazo
                                  </span>
                                ) : (
                                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 inline-flex items-center gap-1">
                                    <AlertTriangle className="w-3 h-3 text-amber-700" /> Desvio ({winStatus.completedStatus === 'DEVIATION_EARLY' ? `-${winStatus.deviationDays}d` : `+${winStatus.deviationDays}d`})
                                  </span>
                                )
                              )}

                              {!isCompleted && winStatus && (
                                <>
                                  {winStatus.pendingStatus === 'OVERDUE' && (
                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-800 border border-red-300 animate-pulse inline-flex items-center gap-1">
                                      <AlertCircle className="w-3 h-3 text-red-700" /> Atrasada (+{winStatus.daysDiff}d)
                                    </span>
                                  )}
                                  {winStatus.pendingStatus === 'DUE_NOW' && (
                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 inline-flex items-center gap-1">
                                      <Clock className="w-3 h-3 text-amber-700" /> Janela Aberta ({winStatus.daysDiff}d)
                                    </span>
                                  )}
                                  {winStatus.pendingStatus === 'UPCOMING' && (
                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 inline-flex items-center gap-1">
                                      <Calendar className="w-3 h-3 text-blue-600" /> Prevista (em {winStatus.daysDiff}d)
                                    </span>
                                  )}
                                </>
                              )}

                              {!isCompleted && !winStatus && sNum === 1 && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 border border-blue-200 inline-flex items-center gap-1">
                                  <Clock className="w-3 h-3 text-blue-700" /> Baseline Pendente
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-500 mt-0.5">{subtitleText}</p>
                          </div>
                        </div>

                        <button
                          onClick={() => openSessionEditor(timelineParticipant, sNum)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition shrink-0 inline-flex items-center gap-1.5 ${
                            isCompleted
                              ? 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-300'
                              : 'bg-blue-600 hover:bg-blue-700 text-white shadow-xs'
                          }`}
                        >
                          {isCompleted ? (
                            <>
                              <Edit className="w-3.5 h-3.5 text-slate-500" />
                              <span>Editar</span>
                            </>
                          ) : (
                            <>
                              <Play className="w-3.5 h-3.5 fill-current" />
                              <span>Iniciar Atendimento</span>
                            </>
                          )}
                        </button>
                      </div>

                      {/* Painel da Janela para Sessões Pendentes com Data Alvo Calculada */}
                      {!isCompleted && winStatus && (
                        <div className="mt-3 pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] bg-slate-50/80 p-2.5 rounded-lg">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                            <div>
                              <span className="text-slate-400">Data Alvo:</span>{' '}
                              <span className="font-bold text-slate-800">{winStatus.targetDate.toLocaleDateString('pt-BR')}</span>
                            </div>
                            <div>
                              <span className="text-slate-400">Janela Permitida:</span>{' '}
                              <span className="font-semibold text-slate-700">
                                {winStatus.windowStart.toLocaleDateString('pt-BR')} a {winStatus.windowEnd.toLocaleDateString('pt-BR')}
                              </span>
                            </div>
                            {winStatus.daysDiff !== undefined && (
                              <span className={`text-[10px] font-bold ${winStatus.pendingStatus === 'OVERDUE' ? 'text-red-600' : winStatus.pendingStatus === 'DUE_NOW' ? 'text-amber-700' : 'text-slate-500'}`}>
                                ({winStatus.pendingStatus === 'OVERDUE' ? `${winStatus.daysDiff} dias em atraso` : `em ${winStatus.daysDiff} dias`})
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              openWhatsAppAppointment(
                                timelineParticipant.patient.phoneWhatsApp,
                                timelineParticipant.researchCode,
                                timelineParticipant.patient.fullName,
                                sessionInfo?.title || `Sessão ${sNum}`,
                                winStatus.windowStart,
                                winStatus.windowEnd
                              )
                            }
                            className="flex items-center space-x-1.5 px-2.5 py-1 bg-[#25D366] hover:bg-[#128C7E] text-white rounded-md font-bold text-xs shadow-xs transition shrink-0"
                            title="Enviar convite de retorno com datas da janela clínica pelo WhatsApp"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            <span>Convidar no WhatsApp</span>
                          </button>
                        </div>
                      )}

                      {/* Detalhes Clínicos da Sessão Registrada */}
                      {isCompleted && session && (
                        <div className="mt-3 pt-3 border-t border-emerald-100/80 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                          <div className="bg-white/80 p-2 rounded border border-emerald-100">
                            <span className="text-slate-400 block text-[10px]">Data do Atendimento</span>
                            <span className="font-bold text-slate-800">
                              {new Date(session.sessionDate).toLocaleDateString('pt-BR')}
                            </span>
                          </div>

                          <div className="bg-white/80 p-2 rounded border border-emerald-100">
                            <span className="text-slate-400 block text-[10px]">Cor VITA (Dir / Esq)</span>
                            <span className="font-bold text-slate-800 font-mono">
                              {session.shadeRight || '—'} / {session.shadeLeft || '—'}
                            </span>
                          </div>

                          <div className="bg-white/80 p-2 rounded border border-emerald-100">
                            <span className="text-slate-400 block text-[10px]">Pico Dor EVA (0-10)</span>
                            <span className={`font-bold px-1.5 py-0.5 rounded text-[10px] ${getPainBadgeColor(peakPain)}`}>
                              {Number(peakPain).toFixed(1)} / 10
                            </span>
                          </div>

                          <div className="bg-white/80 p-2 rounded border border-emerald-100">
                            <span className="text-slate-400 block text-[10px]">Irritação Gengival</span>
                            <span className="font-semibold text-slate-700 truncate block">
                              {session.gingivalIrritation || 'Ausente'}
                            </span>
                          </div>

                          {/* Faixa de Auditoria de Protocolo / Janela */}
                          {winStatus && (
                            <div className="col-span-2 sm:col-span-4 bg-slate-50/90 p-2 rounded border border-slate-200 flex flex-wrap items-center justify-between gap-1 text-[10px]">
                              <div>
                                <span className="text-slate-500">Janela do Protocolo:</span>{' '}
                                <span className="font-semibold text-slate-700">
                                  {winStatus.windowStart.toLocaleDateString('pt-BR')} a {winStatus.windowEnd.toLocaleDateString('pt-BR')}
                                </span>
                                <span className="text-slate-400 ml-1">(Alvo: {winStatus.targetDate.toLocaleDateString('pt-BR')})</span>
                              </div>
                              <div>
                                {winStatus.completedStatus === 'ON_TIME' ? (
                                  <span className="text-emerald-700 font-bold inline-flex items-center gap-1">
                                    <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Executada em conformidade
                                  </span>
                                ) : (
                                  <span className="text-amber-800 font-bold inline-flex items-center gap-1">
                                    <AlertTriangle className="w-3 h-3 text-amber-700" /> Desvio de protocolo ({winStatus.completedStatus === 'DEVIATION_EARLY' ? `-${winStatus.deviationDays}d` : `+${winStatus.deviationDays}d`})
                                  </span>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                });
              })()}
            </div>

            {/* Footer */}
            <div className="mt-6 flex justify-end pt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowTimelineModal(false)}
                className="px-5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-lg transition"
              >
                Fechar Linha do Tempo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Configuração da Trilha de Atendimento Clínico (Admin & Coordenador) */}
      {showTrailEditorModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-50 overflow-y-auto animate-fadeIn">
          <div className="bg-white rounded-3xl shadow-2xl max-w-4xl w-full border border-slate-200 my-6 max-h-[92vh] flex flex-col overflow-hidden">
            {/* Header */}
            <div className="border-b border-slate-100 p-5 sm:p-6 pb-4 bg-gradient-to-r from-slate-50 via-white to-blue-50/40 shrink-0">
              <div className="flex justify-between items-start gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-xs shrink-0">
                    <Sliders className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      Editor da Trilha de Atendimento & Sessões Clínicas
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Personalize as consultas, nomes, intervalos, checklists e quais módulos clínicos (cor dental, odontograma, dor EVA, cronômetro) aparecem no atendimento deste estudo.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowTrailEditorModal(false)}
                  className="text-slate-400 hover:text-slate-600 p-1.5 rounded-xl hover:bg-slate-100 transition shrink-0 cursor-pointer"
                  title="Fechar editor"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {trailSuccessMsg && (
                <div className="mt-3 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold rounded-xl flex items-center gap-2 animate-fadeIn">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>{trailSuccessMsg}</span>
                </div>
              )}
            </div>

            {/* Conteúdo com rolagem */}
            <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6 text-xs">
              {/* Lista de Sessões da Trilha */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800 text-xs uppercase tracking-wider">
                    Consultas Presenciais da Trilha ({trailSessions.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const nextNum = trailSessions.length + 1;
                      const newSess: StudySessionProtocol = {
                        id: `sess_${Date.now()}`,
                        sessionNumber: nextNum,
                        name: `Sessão ${nextNum}: Atendimento Clínico`,
                        type: nextNum <= 2 ? 'CLINICAL' : 'EVALUATION',
                        daysFromPrevious: nextNum === 1 ? 0 : 7,
                        toleranceDays: nextNum === 1 ? 0 : 2,
                        durationMinutes: 30,
                        description: 'Consulta clínica presencial conforme protocolo.',
                        requiresPatientQuestionnaire: false,
                        clinicalModules: {
                          colorGuide: false,
                          toothMapping: false,
                          painVAS: false,
                          softTissueExam: false,
                          timer: false,
                        },
                        clinicalChecklist: [
                          'Anti-sepsia e isolamento adequado do campo operatório',
                          'Execução dos passos clínicos conforme protocolo da pesquisa',
                          'Checagem imediata pós-atendimento',
                        ],
                      };
                      setTrailSessions([...trailSessions, newSess]);
                    }}
                    className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-2xs transition flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Adicionar consulta à trilha</span>
                  </button>
                </div>

                <div className="space-y-4">
                  {trailSessions.map((sess, idx) => {
                    const isFirst = sess.sessionNumber === 1;
                    return (
                      <div
                        key={sess.id || idx}
                        className="p-4 sm:p-5 bg-white border border-slate-200 rounded-2xl shadow-2xs space-y-4 hover:border-slate-300 transition"
                      >
                        {/* Linha 1: Número da Sessão, Tipo e Botão Excluir */}
                        <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
                          <div className="flex items-center gap-2">
                            <span className="w-7 h-7 rounded-xl bg-blue-50 text-blue-700 font-bold flex items-center justify-center font-mono text-xs border border-blue-200">
                              S{sess.sessionNumber}
                            </span>
                            <span className="font-bold text-slate-800 text-sm">
                              {sess.name || `Sessão ${sess.sessionNumber}`}
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                if (trailSessions.length <= 1) {
                                  alert('O estudo deve conter pelo menos 1 consulta na trilha.');
                                  return;
                                }
                                const updated = trailSessions
                                  .filter((_, sIdx) => sIdx !== idx)
                                  .map((s, newIdx) => ({
                                    ...s,
                                    sessionNumber: newIdx + 1,
                                  }));
                                setTrailSessions(updated);
                              }}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                              title="Remover esta consulta da trilha"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {/* Linha 2: Nome e Tipo de Atendimento */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="sm:col-span-2">
                            <label className="block font-bold text-slate-700 uppercase tracking-wider text-[10px] mb-1">
                              Nome da Consulta na Trilha:
                            </label>
                            <input
                              type="text"
                              value={sess.name}
                              onChange={(e) => {
                                const updated = [...trailSessions];
                                updated[idx] = { ...sess, name: e.target.value };
                                setTrailSessions(updated);
                              }}
                              placeholder="Ex: Sessão 1: Intervenção Inicial e Moldagem"
                              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white text-slate-800 font-semibold focus:ring-2 focus:ring-blue-500 focus:outline-none"
                            />
                          </div>

                          <div>
                            <label className="block font-bold text-slate-700 uppercase tracking-wider text-[10px] mb-1">
                              Tipo de Atendimento:
                            </label>
                            <select
                              value={sess.type || 'CLINICAL'}
                              onChange={(e) => {
                                const updated = [...trailSessions];
                                updated[idx] = { ...sess, type: e.target.value as any };
                                setTrailSessions(updated);
                              }}
                              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white text-slate-800 font-semibold focus:ring-2 focus:ring-blue-500 focus:outline-none"
                            >
                              <option value="CLINICAL">Intervenção / Procedimento Clínico</option>
                              <option value="EVALUATION">Avaliação / Retorno de Acompanhamento</option>
                            </select>
                          </div>
                        </div>

                        {/* Linha 3: Intervalos e Tolerância */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200/80">
                          <div>
                            <label className="block font-semibold text-slate-600 text-[10px] mb-1">
                              Dias após a consulta anterior:
                            </label>
                            <input
                              type="number"
                              min={0}
                              value={sess.daysFromPrevious ?? 0}
                              onChange={(e) => {
                                const updated = [...trailSessions];
                                updated[idx] = { ...sess, daysFromPrevious: Number(e.target.value) || 0 };
                                setTrailSessions(updated);
                              }}
                              disabled={isFirst}
                              className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white text-slate-800 font-mono disabled:opacity-50"
                            />
                            {isFirst && <span className="text-[9px] text-slate-400">Sessão inicial (0 dias)</span>}
                          </div>

                          <div>
                            <label className="block font-semibold text-slate-600 text-[10px] mb-1">
                              Janela de tolerância (± dias):
                            </label>
                            <input
                              type="number"
                              min={0}
                              value={sess.toleranceDays ?? 2}
                              onChange={(e) => {
                                const updated = [...trailSessions];
                                updated[idx] = { ...sess, toleranceDays: Number(e.target.value) || 0 };
                                setTrailSessions(updated);
                              }}
                              className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white text-slate-800 font-mono"
                            />
                          </div>

                          <div>
                            <label className="block font-semibold text-slate-600 text-[10px] mb-1">
                              Duração estimada (minutos):
                            </label>
                            <input
                              type="number"
                              min={5}
                              step={5}
                              value={sess.durationMinutes ?? 30}
                              onChange={(e) => {
                                const updated = [...trailSessions];
                                updated[idx] = { ...sess, durationMinutes: Number(e.target.value) || 30 };
                                setTrailSessions(updated);
                              }}
                              className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white text-slate-800 font-mono"
                            />
                          </div>
                        </div>

                        {/* Linha 4: Módulos Clínicos Ativos nesta Consulta na Cadeira */}
                        <div className="space-y-2">
                          <span className="block font-bold text-slate-700 uppercase tracking-wider text-[10px]">
                            Módulos Clínicos que devem aparecer na tela durante o atendimento:
                          </span>
                          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                            {/* Cor Dental */}
                            <label className={`p-2.5 rounded-xl border flex items-center gap-2 cursor-pointer transition ${
                              sess.clinicalModules?.colorGuide ? 'bg-amber-50 border-amber-300 text-amber-950 font-bold' : 'bg-white border-slate-200 text-slate-600'
                            }`}>
                              <input
                                type="checkbox"
                                checked={Boolean(sess.clinicalModules?.colorGuide)}
                                onChange={(e) => {
                                  const updated = [...trailSessions];
                                  const isChecking = e.target.checked;
                                  const prevMods = sess.clinicalModules || {};
                                  const defaultModels: ColorAssessmentModel[] = ['VITA_CLASSICAL'];
                                  const activeModels: ColorAssessmentModel[] | undefined = isChecking
                                    ? (prevMods.colorModels && prevMods.colorModels.length > 0 ? prevMods.colorModels : defaultModels)
                                    : prevMods.colorModels;
                                  const mods: SessionClinicalModules = {
                                    ...prevMods,
                                    colorGuide: isChecking,
                                    colorModels: activeModels,
                                  };
                                  updated[idx] = { ...sess, clinicalModules: mods };
                                  setTrailSessions(updated);
                                }}
                                className="w-4 h-4 text-amber-600 rounded"
                              />
                              <div className="min-w-0">
                                <span className="text-xs block">Aferição de Cor (VITA)</span>
                                <span className="text-[10px] text-slate-400 font-normal">Escalas e Espectrofotômetro</span>
                              </div>
                            </label>

                            {/* Mapeamento Dentário */}
                            <label className={`p-2.5 rounded-xl border flex items-center gap-2 cursor-pointer transition ${
                              sess.clinicalModules?.toothMapping ? 'bg-blue-50 border-blue-300 text-blue-950 font-bold' : 'bg-white border-slate-200 text-slate-600'
                            }`}>
                              <input
                                type="checkbox"
                                checked={Boolean(sess.clinicalModules?.toothMapping)}
                                onChange={(e) => {
                                  const updated = [...trailSessions];
                                  const mods = { ...(sess.clinicalModules || {}), toothMapping: e.target.checked };
                                  updated[idx] = { ...sess, clinicalModules: mods };
                                  setTrailSessions(updated);
                                }}
                                className="w-4 h-4 text-blue-600 rounded"
                              />
                              <div className="min-w-0">
                                <span className="text-xs block">Mapeamento de Dentes</span>
                                <span className="text-[10px] text-slate-400 font-normal">Elementos tratados no Passo 1</span>
                              </div>
                            </label>

                            {/* Cronômetro */}
                            <label className={`p-2.5 rounded-xl border flex items-center gap-2 cursor-pointer transition ${
                              sess.clinicalModules?.timer ? 'bg-indigo-50 border-indigo-300 text-indigo-950 font-bold' : 'bg-white border-slate-200 text-slate-600'
                            }`}>
                              <input
                                type="checkbox"
                                checked={Boolean(sess.clinicalModules?.timer)}
                                onChange={(e) => {
                                  const updated = [...trailSessions];
                                  const mods = { ...(sess.clinicalModules || {}), timer: e.target.checked };
                                  updated[idx] = { ...sess, clinicalModules: mods };
                                  setTrailSessions(updated);
                                }}
                                className="w-4 h-4 text-indigo-600 rounded"
                              />
                              <div className="min-w-0">
                                <span className="text-xs block">Cronômetro de Intervenção</span>
                                <span className="text-[10px] text-slate-400 font-normal">Timer com play/pause no Passo 2</span>
                              </div>
                            </label>

                            {/* Escala EVA de Dor */}
                            <label className={`p-2.5 rounded-xl border flex items-center gap-2 cursor-pointer transition ${
                              sess.clinicalModules?.painVAS ? 'bg-rose-50 border-rose-300 text-rose-950 font-bold' : 'bg-white border-slate-200 text-slate-600'
                            }`}>
                              <input
                                type="checkbox"
                                checked={Boolean(sess.clinicalModules?.painVAS)}
                                onChange={(e) => {
                                  const updated = [...trailSessions];
                                  const mods = { ...(sess.clinicalModules || {}), painVAS: e.target.checked };
                                  updated[idx] = { ...sess, clinicalModules: mods };
                                  setTrailSessions(updated);
                                }}
                                className="w-4 h-4 text-rose-600 rounded"
                              />
                              <div className="min-w-0">
                                <span className="text-xs block">Escala EVA de Dor (0-10)</span>
                                <span className="text-[10px] text-slate-400 font-normal">Desfecho imediato no Passo 3</span>
                              </div>
                            </label>

                            {/* Tecidos Moles */}
                            <label className={`p-2.5 rounded-xl border flex items-center gap-2 cursor-pointer transition ${
                              sess.clinicalModules?.softTissueExam ? 'bg-emerald-50 border-emerald-300 text-emerald-950 font-bold' : 'bg-white border-slate-200 text-slate-600'
                            }`}>
                              <input
                                type="checkbox"
                                checked={Boolean(sess.clinicalModules?.softTissueExam)}
                                onChange={(e) => {
                                  const updated = [...trailSessions];
                                  const mods = { ...(sess.clinicalModules || {}), softTissueExam: e.target.checked };
                                  updated[idx] = { ...sess, clinicalModules: mods };
                                  setTrailSessions(updated);
                                }}
                                className="w-4 h-4 text-emerald-600 rounded"
                              />
                              <div className="min-w-0">
                                <span className="text-xs block">Exame de Tecidos Moles</span>
                                <span className="text-[10px] text-slate-400 font-normal">Margem/mucosa no Passo 3</span>
                              </div>
                            </label>

                            {/* Diário do Paciente */}
                            <label className={`p-2.5 rounded-xl border flex items-center gap-2 cursor-pointer transition ${
                              sess.requiresPatientQuestionnaire ? 'bg-purple-50 border-purple-300 text-purple-950 font-bold' : 'bg-white border-slate-200 text-slate-600'
                            }`}>
                              <input
                                type="checkbox"
                                checked={Boolean(sess.requiresPatientQuestionnaire)}
                                onChange={(e) => {
                                  const updated = [...trailSessions];
                                  updated[idx] = { ...sess, requiresPatientQuestionnaire: e.target.checked };
                                  setTrailSessions(updated);
                                }}
                                className="w-4 h-4 text-purple-600 rounded"
                              />
                              <div className="min-w-0">
                                <span className="text-xs block">Questionário Pós-Consulta</span>
                                <span className="text-[10px] text-slate-400 font-normal">WhatsApp com link do portal</span>
                              </div>
                            </label>
                          </div>

                          {/* Sub-seleção dos Modelos de Tomada de Cor no Protocolo */}
                          {sess.clinicalModules?.colorGuide && (
                            <div className="p-3 bg-amber-50/70 rounded-xl border border-amber-200 space-y-2">
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] font-bold text-amber-950 flex items-center gap-1.5">
                                  <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                                  <span>Modelos de Tomada de Cor para esta Sessão:</span>
                                </span>
                                <span className="text-[10px] text-amber-800 font-semibold bg-amber-100 px-2 py-0.5 rounded-full">
                                  {(sess.clinicalModules?.colorModels || ['VITA_CLASSICAL']).length} de 3 selecionados
                                </span>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                {COLOR_MODEL_OPTIONS.map((cMod) => {
                                  const currentSelected = sess.clinicalModules?.colorModels || ['VITA_CLASSICAL'];
                                  const isSel = currentSelected.includes(cMod.id);
                                  return (
                                    <button
                                      key={cMod.id}
                                      type="button"
                                      onClick={() => {
                                        const updated = [...trailSessions];
                                        const prev: ColorAssessmentModel[] = sess.clinicalModules?.colorModels || ['VITA_CLASSICAL'];
                                        const next: ColorAssessmentModel[] = isSel ? prev.filter((m) => m !== cMod.id) : [...prev, cMod.id];
                                        const mods: SessionClinicalModules = {
                                          ...(sess.clinicalModules || {}),
                                          colorGuide: next.length > 0,
                                          colorModels: next,
                                        };
                                        updated[idx] = { ...sess, clinicalModules: mods };
                                        setTrailSessions(updated);
                                      }}
                                      className={`p-2 rounded-lg border text-left text-xs transition flex flex-col justify-between cursor-pointer ${
                                        isSel
                                          ? 'bg-white border-amber-400 text-amber-950 font-bold shadow-xs'
                                          : 'bg-white/60 border-amber-200/60 text-slate-500'
                                      }`}
                                    >
                                      <div className="flex items-center justify-between w-full mb-1">
                                        <span className="flex items-center gap-1 text-[11px]">
                                          <span>{cMod.icon}</span>
                                          <span>{cMod.name}</span>
                                        </span>
                                        <div className={`w-3.5 h-3.5 rounded flex items-center justify-center text-[9px] ${
                                          isSel ? 'bg-amber-500 text-white' : 'border border-slate-300'
                                        }`}>
                                          {isSel && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                                        </div>
                                      </div>
                                      <span className="text-[10px] text-amber-800 font-medium">{cMod.badge}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Linha 5: Checklist da Sessão */}
                        <div className="pt-2 border-t border-slate-100 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-slate-700 text-[10px] uppercase tracking-wider">
                              Checklist de Etapas Clínicas desta Sessão:
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                const currentCheck = sess.clinicalChecklist || [];
                                const updated = [...trailSessions];
                                updated[idx] = { ...sess, clinicalChecklist: [...currentCheck, 'Nova etapa clínica do protocolo'] };
                                setTrailSessions(updated);
                              }}
                              className="text-[10px] text-blue-600 hover:text-blue-800 font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                              <span>Adicionar etapa</span>
                            </button>
                          </div>

                          <div className="space-y-1.5">
                            {((sess.clinicalChecklist && sess.clinicalChecklist.length > 0)
                              ? sess.clinicalChecklist
                              : ['Anti-sepsia e isolamento adequado do campo operatório', 'Execução minuciosa conforme protocolo aprovado']
                            ).map((item, itemIdx) => (
                              <div key={itemIdx} className="flex items-center gap-2">
                                <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                <input
                                  type="text"
                                  value={item}
                                  onChange={(e) => {
                                    const currentCheck = [...(sess.clinicalChecklist || ['Anti-sepsia e isolamento', 'Execução'])];
                                    currentCheck[itemIdx] = e.target.value;
                                    const updated = [...trailSessions];
                                    updated[idx] = { ...sess, clinicalChecklist: currentCheck };
                                    setTrailSessions(updated);
                                  }}
                                  className="flex-1 px-2.5 py-1 border border-slate-200 rounded-lg text-xs bg-slate-50 focus:bg-white text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    const currentCheck = (sess.clinicalChecklist || []).filter((_, cIdx) => cIdx !== itemIdx);
                                    const updated = [...trailSessions];
                                    updated[idx] = { ...sess, clinicalChecklist: currentCheck };
                                    setTrailSessions(updated);
                                  }}
                                  className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                                  title="Remover etapa"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Rodapé do Modal */}
            <div className="border-t border-slate-200 p-4 sm:p-5 bg-slate-50 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
              <span className="text-xs text-slate-600">
                Total de <strong>{trailSessions.length} consultas</strong> configuradas para a trilha deste estudo.
              </span>

              <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                <button
                  type="button"
                  onClick={() => setShowTrailEditorModal(false)}
                  disabled={savingTrail}
                  className="px-4 py-2 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 rounded-xl text-xs font-bold transition cursor-pointer"
                >
                  Cancelar
                </button>

                <button
                  type="button"
                  onClick={handleSaveTrail}
                  disabled={savingTrail || trailSessions.length === 0}
                  className="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-xs transition disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
                >
                  {savingTrail ? (
                    <>
                      <RotateCcw className="w-3.5 h-3.5 animate-spin" />
                      <span>Salvando trilha...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                      <span>Salvar trilha de atendimento</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Registro e Edição de Sessão Clínica */}
      {showSessionModal && currentSessionForm && (() => {
        const protoSession = studyProtocol.sessions.find(
          (s) => s.sessionNumber === currentSessionForm.sessionNumber
        );
        const sessionInfo = SESSION_DEFINITIONS[currentSessionForm.sessionNumber];
        const displayTitle = protoSession?.name || sessionInfo?.title || `Registro Clínico: Sessão ${currentSessionForm.sessionNumber}`;
        const displaySubtitle = protoSession?.description || sessionInfo?.subtitle || 'Preencha os desfechos aferidos durante a consulta.';

        // Determinar módulos clínicos configurados para esta sessão específica no protocolo do estudo
        const hasColorGuide = protoSession?.clinicalModules?.colorGuide === true;
        const hasToothMapping = protoSession?.clinicalModules?.toothMapping === true;
        const hasPainVAS = protoSession?.clinicalModules?.painVAS === true;
        const hasSoftTissueExam = protoSession?.clinicalModules?.softTissueExam === true;
        const hasTimer = Boolean(protoSession?.clinicalModules?.timer || protoSession?.clinicalModules?.gelTimer);
        const isInterventionSession = protoSession?.type === 'CLINICAL' || currentSessionForm.sessionNumber === 1;

        // Formulários eCRF cadastrados para este projeto com questões avaliáveis para preenchimento clínico
        const projectFormsWithQuestions = (project?.forms || []).map((f) => {
          let parsedQuestions: any[] = [];
          try {
            parsedQuestions = JSON.parse(f.questionsJson || '[]');
          } catch {
            parsedQuestions = [];
          }
          return {
            ...f,
            parsedQuestions: parsedQuestions.filter((q) => q.type !== 'instruction'),
          };
        }).filter((f) => {
          if (f.parsedQuestions.length === 0) return false;
          const lowerT = f.title.toLowerCase();
          const lowerD = (f.description || '').toLowerCase();
          // Verificar no protocolo se este formulário é do paciente ou do pesquisador
          const matchingProtoForm = (studyProtocol.forms || []).find(
            (pf) =>
              pf.title.toLowerCase().trim() === lowerT.trim() ||
              lowerD.includes(`protocolformid: ${pf.id.toLowerCase()}`) ||
              (pf.id === 'eva' && (lowerT.includes('eva') || lowerT.includes('sensibil'))) ||
              ((pf.id === 'oes' || pf.id === 'eeo') && (lowerT.includes('oes') || lowerT.includes('eeo') || lowerT.includes('estética') || lowerT.includes('estetica'))) ||
              (pf.id === 'ohip' && lowerT.includes('ohip')) ||
              (pf.id === 'satisfaction' && lowerT.includes('satisfa')) ||
              (pf.id === 'habits' && (lowerT.includes('hábito') || lowerT.includes('habito')))
          );
          const isExplicitResearcher =
            f.description?.includes('Preenchido por: Pesquisador') ||
            matchingProtoForm?.respondent === 'RESEARCHER';
          const isPatientProm =
            !isExplicitResearcher &&
            Boolean(
              matchingProtoForm?.respondent === 'PATIENT' ||
              f.description?.includes('Preenchido por: Paciente') ||
              lowerD.includes('proms') ||
              lowerD.includes('relatados pelo paciente') ||
              lowerT.includes('ohip') ||
              lowerT.includes('oes') ||
              lowerT.includes('eeo') ||
              lowerT.includes('estética orofacial') ||
              lowerT.includes('satisfa') ||
              lowerT.includes('hábito') ||
              lowerT.includes('escala visual analógica de sensibilidade')
            );
          if (isPatientProm) return false;
          const assignedIds = protoSession?.forms || [];
          if (assignedIds.length === 0) return isExplicitResearcher;
          return (
            assignedIds.includes(f.id) ||
            (matchingProtoForm ? assignedIds.includes(matchingProtoForm.id) : false)
          );
        });

        const ribbonSteps = [
          { step: 1, title: 'Parâmetros Iniciais', sub: 'Data & Checagem' },
          { step: 2, title: isInterventionSession ? 'Intervenção' : 'Avaliação', sub: isInterventionSession ? 'Procedimento & Timer' : 'Protocolo & Exame' },
          { step: 3, title: 'Desfechos & eCRF', sub: projectFormsWithQuestions.length > 0 ? `${projectFormsWithQuestions.length} Ficha(s) eCRF` : 'Sensibilidade & Tecidos' },
          { step: 4, title: 'Conclusão', sub: 'Equipe & Portal' },
        ];

        const formatTimer = (sec: number) => {
          const m = Math.floor(sec / 60);
          const s = sec % 60;
          return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
        };

        const getPatientDiaryWhatsAppUrl = () => {
          if (!currentSessionParticipant) return '';
          const phone = currentSessionParticipant.patient.phoneWhatsApp.replace(/\D/g, '');
          const cleanPhone = phone.startsWith('55') ? phone : `55${phone}`;
          const code = currentSessionParticipant.researchCode;
          const patientFirstName = currentSessionParticipant.patient.fullName.split(' ')[0];
          const origin = typeof window !== 'undefined' ? window.location.origin : 'https://pesquisaclinicapuc.com.br';
          const diaryUrl = `${origin}/paciente?code=${code}`;
          const sessionName = protoSession?.name || `Sessão ${currentSessionForm.sessionNumber}`;
          const requiresProms = protoSession?.requiresPatientQuestionnaire !== false;

          if (!requiresProms) {
            const text = `Olá, ${patientFirstName}! Seu atendimento clínico da ${sessionName} foi realizado com sucesso na UEPG.\n\nPara esta consulta, o procedimento foi 100% clínico e não há questionários ou diários para responder no celular.\n\nQualquer dúvida ou intercorrência, nossa equipe está sempre à sua disposição!`;
            return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`;
          }

          const qIds = protoSession?.patientQuestionnaireIds || ['eva'];
          const qFreqs = (protoSession as any)?.questionnaireFrequencies || {};
          const formatFreqText = (id: string, defaultDesc: string) => {
            const freq = qFreqs[id];
            if (!freq) return defaultDesc;
            if (freq === 'GCP_HOURS') return '1h hoje, 24h amanhã, 48h em 2 dias';
            if (freq === 'DAILY') return 'preenchimento diário a cada 24h';
            if (freq === 'EVERY_48H') return 'a cada 48 horas';
            if (freq === 'WEEKLY') return 'semanal (a cada 7 dias)';
            if (freq === 'BIWEEKLY') return 'a cada 14 dias';
            if (freq === 'ONCE') return 'resposta única';
            if (freq === 'CUSTOM') {
              const customInfo = (protoSession as any)?.questionnaireCustomIntervals?.[id];
              return customInfo?.days ? `a cada ${customInfo.days} dias` : 'intervalo personalizado';
            }
            return defaultDesc;
          };

          const bullets: string[] = [];
          if (qIds.includes('eva')) {
            bullets.push(`• Diário de Sensibilidade & Dor (${formatFreqText('eva', '1h hoje, 24h amanhã, 48h em 2 dias')})`);
          }
          if (qIds.includes('ohip')) {
            bullets.push(`• Questionário OHIP-14 (${formatFreqText('ohip', 'resposta única')})`);
          }
          if (qIds.includes('satisfaction')) {
            bullets.push(`• Avaliação de Satisfação com o Tratamento (${formatFreqText('satisfaction', 'resposta única')})`);
          }
          if (qIds.includes('habits')) {
            bullets.push(`• Diário de Hábitos, Higiene e Dieta (${formatFreqText('habits', 'preenchimento diário')})`);
          }
          if (qIds.includes('surgery_edema')) {
            bullets.push(`• Acompanhamento de Edema Facial (${formatFreqText('surgery_edema', '1h, 24h e 48h')})`);
          }

          let text = `Olá, ${patientFirstName}! Seu atendimento clínico da ${sessionName} foi realizado com sucesso na UEPG.\n\nPor favor, acompanhe e registre seus relatos no seu Portal do Paciente:\n👉 ${diaryUrl}\n\n`;
          if (bullets.length > 0) {
            text += `Questionários disponíveis para esta sessão:\n${bullets.join('\n')}\n\n`;
          }
          if (protoSession?.patientInstructions) {
            text += `📌 Orientações da equipe:\n${protoSession.patientInstructions}\n\n`;
          }
          text += `Qualquer dúvida ou desconforto incomum, estamos à sua inteira disposição!`;

          return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`;
        };

        return (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-50 overflow-y-auto">
            <div className="bg-white rounded-3xl shadow-2xl max-w-2xl w-full border border-slate-200 my-6 max-h-[92vh] flex flex-col overflow-hidden animate-fadeIn">
              
              {/* Cabeçalho do Atendimento Clínico */}
              <div className="border-b border-slate-100 p-5 sm:p-6 pb-4 bg-gradient-to-r from-slate-50 via-white to-blue-50/40">
                <div className="flex justify-between items-start gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-600 text-white shadow-2xs font-mono">
                        Sessão {currentSessionForm.sessionNumber}
                      </span>
                      <h3 className="text-lg font-bold text-slate-900 tracking-tight">
                        {displayTitle}
                      </h3>
                    </div>

                    {/* Ficha Resumida do Voluntário na Cadeira */}
                    {currentSessionParticipant && (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2 text-xs text-slate-600">
                        <span>
                          Voluntário(a): <strong className="text-slate-900 font-bold">{currentSessionParticipant.patient.fullName}</strong>
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono font-bold text-[11px] border border-slate-200">
                          {currentSessionParticipant.researchCode}
                        </span>
                        {currentSessionParticipant.signatures && currentSessionParticipant.signatures.length > 0 && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 font-semibold bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            TCLE Assinado
                          </span>
                        )}
                        {!isBlindedUser && currentSessionParticipant.group && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-blue-900 font-bold bg-blue-50 px-2 py-0.5 rounded-md border border-blue-200">
                            <Shuffle className="w-3 h-3 text-blue-600" />
                            <span>{currentSessionParticipant.group}</span>
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowSessionModal(false)}
                    className="text-slate-400 hover:text-slate-600 p-1.5 rounded-xl hover:bg-slate-100 transition shrink-0 cursor-pointer"
                    title="Fechar atendimento"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Trilha Guiada de Atendimento (Stepper Ribbon) */}
              <div className="bg-slate-50/80 border-b border-slate-200 px-5 sm:px-6 py-3 shrink-0">
                <div className="flex items-center justify-between">
                  {ribbonSteps.map((s, idx, arr) => {
                    const isCurrent = sessionStep === s.step;
                    const isPast = sessionStep > s.step;
                    return (
                      <React.Fragment key={s.step}>
                        <button
                          type="button"
                          onClick={() => setSessionStep(s.step)}
                          className="flex items-center gap-2 group cursor-pointer focus:outline-none"
                        >
                          <div
                            className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                              isPast
                                ? 'bg-emerald-600 text-white shadow-2xs'
                                : isCurrent
                                ? 'bg-blue-600 text-white ring-4 ring-blue-100 shadow-2xs'
                                : 'bg-white border-2 border-slate-300 text-slate-400 group-hover:border-slate-400'
                            }`}
                          >
                            {isPast ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : s.step}
                          </div>
                          <div className="hidden sm:block text-left">
                            <span
                              className={`block text-xs font-bold leading-tight ${
                                isCurrent ? 'text-blue-700' : isPast ? 'text-slate-800' : 'text-slate-400'
                              }`}
                            >
                              {s.title}
                            </span>
                            <span className="block text-[10px] text-slate-400 leading-tight">
                              {s.sub}
                            </span>
                          </div>
                        </button>
                        {idx < arr.length - 1 && (
                          <div
                            className={`flex-1 h-0.5 mx-2 rounded transition-all ${
                              sessionStep > idx + 1 ? 'bg-emerald-500' : 'bg-slate-200'
                            }`}
                          />
                        )}
                      </React.Fragment>
                    );
                  })}
                </div>
              </div>

              {/* Formulário com Passos */}
              <form onSubmit={handleSaveSession} className="flex-1 flex flex-col justify-between overflow-hidden">
                <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5 text-xs">
                  
                  {/* ===================== PASSO 1: LINHA DE BASE & CHECAGEM ===================== */}
                  {sessionStep === 1 && (
                    <div className="space-y-4 animate-fadeIn">
                      <div className="flex items-center gap-2 text-slate-900 font-bold text-sm border-b border-slate-100 pb-2">
                        <Sparkles className="w-4 h-4 text-amber-500" />
                        <span>Etapa 1: Checagem inicial e parâmetros</span>
                      </div>

                      {/* Data do Atendimento */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block font-bold text-slate-700 uppercase tracking-wider text-[11px] mb-1">
                            Data do Atendimento Clínico <span className="text-red-500">*</span>
                          </label>
                          <input
                            type="date"
                            required
                            value={currentSessionForm.sessionDate}
                            onChange={(e) =>
                              setCurrentSessionForm({ ...currentSessionForm, sessionDate: e.target.value })
                            }
                            className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="block font-bold text-slate-700 uppercase tracking-wider text-[11px] mb-1">
                            Tipo de Atendimento
                          </label>
                          <div className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 font-semibold flex items-center gap-1.5">
                            <Stethoscope className="w-3.5 h-3.5 text-blue-600" />
                            <span>
                              {protoSession?.name || (currentSessionForm.sessionNumber === 1
                                ? 'Sessão 1: Atendimento Inicial'
                                : `Sessão ${currentSessionForm.sessionNumber}: Atendimento Clínico`)}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Mapeamento de Dentes / Elementos Tratados (se ativo no protocolo) */}
                      {hasToothMapping && (
                        <div className="p-3.5 bg-blue-50/50 border border-blue-200/80 rounded-2xl space-y-2 shadow-2xs">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-blue-950 text-xs inline-flex items-center gap-1.5">
                              <span>🦷</span>
                              <span>Mapeamento de dentes / elementos tratados</span>
                            </span>
                            <span className="text-[10px] text-blue-700 font-medium">Arcada Superior & Inferior</span>
                          </div>
                          <p className="text-[11px] text-blue-900/80">
                            Elementos incluídos no protocolo clínico desta sessão: <strong>13 ao 23 (Arcada Superior)</strong> e <strong>33 ao 43 (Arcada Inferior)</strong>.
                          </p>
                        </div>
                      )}

                      {/* Aferição de Cor Dental (Modelos Configurados no Protocolo) */}
                      {hasColorGuide && (() => {
                        const activeModels: ColorAssessmentModel[] = (
                          colorAssessment.modelsUsed && colorAssessment.modelsUsed.length > 0
                        ) ? colorAssessment.modelsUsed : (
                          protoSession?.clinicalModules?.colorModels && protoSession.clinicalModules.colorModels.length > 0
                            ? protoSession.clinicalModules.colorModels
                            : ['VITA_CLASSICAL']
                        );

                        return (
                          <div className="p-4 bg-amber-50/60 border border-amber-200/90 rounded-2xl space-y-4 shadow-2xs">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200/80 pb-2.5">
                              <div>
                                <span className="font-bold text-amber-950 text-xs inline-flex items-center gap-1.5">
                                  <Sparkles className="w-4 h-4 text-amber-600" />
                                  <span>Aferição de cor dental do estudo</span>
                                </span>
                                <p className="text-[10px] text-amber-900/80 mt-0.5">
                                  Preencha os desfechos com base nos modelos selecionados para esta consulta:
                                </p>
                              </div>

                              {/* Seletor rápido de modelos na própria consulta */}
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {COLOR_MODEL_OPTIONS.map((cMod) => {
                                  const isSel = activeModels.includes(cMod.id);
                                  return (
                                    <button
                                      key={cMod.id}
                                      type="button"
                                      onClick={() => {
                                        const next = isSel
                                          ? activeModels.filter(m => m !== cMod.id)
                                          : [...activeModels, cMod.id];
                                        if (next.length === 0) return;
                                        setColorAssessment(prev => ({
                                          ...prev,
                                          modelsUsed: next,
                                        }));
                                      }}
                                      className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition flex items-center gap-1 cursor-pointer ${
                                        isSel
                                          ? 'bg-amber-600 text-white border-amber-600 shadow-2xs'
                                          : 'bg-white text-slate-600 border-slate-300 hover:bg-amber-50'
                                      }`}
                                    >
                                      <span>{cMod.icon}</span>
                                      <span>{cMod.shortName}</span>
                                      {isSel && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            {/* 1. Modelo 1 - Escala VITA Classical (Ordenada por Valor) */}
                            {activeModels.includes('VITA_CLASSICAL') && (
                              <div className="bg-white p-3.5 rounded-xl border border-amber-300 shadow-2xs space-y-2.5">
                                <div className="flex items-center justify-between">
                                  <span className="font-bold text-amber-950 text-xs flex items-center gap-1.5">
                                    <span>🎨</span>
                                    <span>Modelo 1: Escala VITA Classical (ordenada por valor / luminosidade)</span>
                                  </span>
                                  <span className="text-[10px] text-amber-900 bg-amber-100 font-bold px-2 py-0.5 rounded-full">
                                    16 Níveis (SGU 1 a 16)
                                  </span>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-0.5">
                                  <div className="bg-slate-50/70 p-3 rounded-xl border border-slate-200">
                                    <label className="block font-bold text-slate-800 text-xs mb-1">
                                      Hemi-arco Direito / Dente Teste A
                                    </label>
                                    <select
                                      value={colorAssessment.vitaClassical?.shadeRight || currentSessionForm.shadeRight || 'A3'}
                                      onChange={(e) => {
                                        const sh = e.target.value;
                                        const sgu = getVitaSGU(sh);
                                        setColorAssessment((prev) => ({
                                          ...prev,
                                          vitaClassical: {
                                            ...(prev.vitaClassical || { shadeLeft: 'A3', sguLeft: 9 }),
                                            shadeRight: sh,
                                            sguRight: sgu,
                                          },
                                        }));
                                        setCurrentSessionForm((prev) => ({ ...prev, shadeRight: sh }));
                                      }}
                                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white font-mono font-bold text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                                    >
                                      {VITA_CLASSICAL_SHADES.map((sh, idx) => (
                                        <option key={sh} value={sh}>
                                          Escore {idx + 1} — Tom {sh} {idx === 0 ? '(Mais Claro)' : idx === 15 ? '(Mais Escuro)' : ''}
                                        </option>
                                      ))}
                                    </select>
                                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-600">
                                      <span>Escore numérico (SGU):</span>
                                      <strong className="text-amber-700 bg-white px-2 py-0.5 rounded border border-slate-200">
                                        {colorAssessment.vitaClassical?.sguRight ?? getVitaSGU(currentSessionForm.shadeRight)} / 16
                                      </strong>
                                    </div>
                                  </div>

                                  <div className="bg-slate-50/70 p-3 rounded-xl border border-slate-200">
                                    <label className="block font-bold text-slate-800 text-xs mb-1">
                                      Hemi-arco Esquerdo / Dente Teste B
                                    </label>
                                    <select
                                      value={colorAssessment.vitaClassical?.shadeLeft || currentSessionForm.shadeLeft || 'A3'}
                                      onChange={(e) => {
                                        const sh = e.target.value;
                                        const sgu = getVitaSGU(sh);
                                        setColorAssessment((prev) => ({
                                          ...prev,
                                          vitaClassical: {
                                            ...(prev.vitaClassical || { shadeRight: 'A3', sguRight: 9 }),
                                            shadeLeft: sh,
                                            sguLeft: sgu,
                                          },
                                        }));
                                        setCurrentSessionForm((prev) => ({ ...prev, shadeLeft: sh }));
                                      }}
                                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white font-mono font-bold text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                                    >
                                      {VITA_CLASSICAL_SHADES.map((sh, idx) => (
                                        <option key={sh} value={sh}>
                                          Escore {idx + 1} — Tom {sh} {idx === 0 ? '(Mais Claro)' : idx === 15 ? '(Mais Escuro)' : ''}
                                        </option>
                                      ))}
                                    </select>
                                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-600">
                                      <span>Escore numérico (SGU):</span>
                                      <strong className="text-amber-700 bg-white px-2 py-0.5 rounded border border-slate-200">
                                        {colorAssessment.vitaClassical?.sguLeft ?? getVitaSGU(currentSessionForm.shadeLeft)} / 16
                                      </strong>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            )}

                            {/* 2. Modelo 2 - VITA Bleachedguide 3D-MASTER (29 níveis) */}
                            {activeModels.includes('VITA_3D') && (
                              <div className="bg-white p-3.5 rounded-xl border border-indigo-300 shadow-2xs space-y-2.5">
                                <div className="flex items-center justify-between">
                                  <span className="font-bold text-indigo-950 text-xs flex items-center gap-1.5">
                                    <span>📐</span>
                                    <span>Modelo 2: VITA Bleachedguide 3D-MASTER (Vita 3D)</span>
                                  </span>
                                  <span className="text-[10px] text-indigo-900 bg-indigo-100 font-bold px-2 py-0.5 rounded-full">
                                    29 níveis (15 abas físicas + 14 intermediários)
                                  </span>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-0.5">
                                  <div className="bg-slate-50/70 p-3 rounded-xl border border-slate-200">
                                    <label className="block font-bold text-slate-800 text-xs mb-1">
                                      Hemi-arco Direito / Dente Teste A
                                    </label>
                                    <select
                                      value={colorAssessment.vita3D?.sguRight ?? 5}
                                      onChange={(e) => {
                                        const sgu = Number(e.target.value);
                                        const item = VITA_3D_SHADES.find((s) => s.sgu === sgu);
                                        setColorAssessment((prev) => ({
                                          ...prev,
                                          vita3D: {
                                            ...(prev.vita3D || { sguLeft: 5, labelLeft: '5 (1M1)' }),
                                            sguRight: sgu,
                                            labelRight: item?.display_label || `${sgu}`,
                                          },
                                        }));
                                      }}
                                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white font-bold text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                                    >
                                      {VITA_3D_SHADES.map((s) => (
                                        <option key={s.sgu} value={s.sgu}>
                                          {s.has_physical_tab ? `⭐ Aba Física: ${s.display_label}` : `▫️ ${s.display_label}`}
                                        </option>
                                      ))}
                                    </select>
                                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-600">
                                      <span>Escore 3D (SGU):</span>
                                      <strong className="text-indigo-700 bg-white px-2 py-0.5 rounded border border-slate-200">
                                        Nível {colorAssessment.vita3D?.sguRight ?? 5} / 29
                                      </strong>
                                    </div>
                                  </div>

                                  <div className="bg-slate-50/70 p-3 rounded-xl border border-slate-200">
                                    <label className="block font-bold text-slate-800 text-xs mb-1">
                                      Hemi-arco Esquerdo / Dente Teste B
                                    </label>
                                    <select
                                      value={colorAssessment.vita3D?.sguLeft ?? 5}
                                      onChange={(e) => {
                                        const sgu = Number(e.target.value);
                                        const item = VITA_3D_SHADES.find((s) => s.sgu === sgu);
                                        setColorAssessment((prev) => ({
                                          ...prev,
                                          vita3D: {
                                            ...(prev.vita3D || { sguRight: 5, labelRight: '5 (1M1)' }),
                                            sguLeft: sgu,
                                            labelLeft: item?.display_label || `${sgu}`,
                                          },
                                        }));
                                      }}
                                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white font-bold text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                                    >
                                      {VITA_3D_SHADES.map((s) => (
                                        <option key={s.sgu} value={s.sgu}>
                                          {s.has_physical_tab ? `⭐ Aba Física: ${s.display_label}` : `▫️ ${s.display_label}`}
                                        </option>
                                      ))}
                                    </select>
                                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-600">
                                      <span>Escore 3D (SGU):</span>
                                      <strong className="text-indigo-700 bg-white px-2 py-0.5 rounded border border-slate-200">
                                        Nível {colorAssessment.vita3D?.sguLeft ?? 5} / 29
                                      </strong>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            )}

                            {/* 3. Modelo 3 - VITA Easyshade (Espectrofotômetro L* a* b*) */}
                            {activeModels.includes('VITA_EASYSHADE') && (
                              <div className="bg-white p-3.5 rounded-xl border border-emerald-300 shadow-2xs space-y-2.5">
                                <div className="flex items-center justify-between">
                                  <span className="font-bold text-emerald-950 text-xs flex items-center gap-1.5">
                                    <span>📟</span>
                                    <span>Modelo 3: VITA Easyshade (espectrofotômetro digital CIELAB)</span>
                                  </span>
                                  <span className="text-[10px] text-emerald-900 bg-emerald-100 font-bold px-2 py-0.5 rounded-full">
                                    Coordenadas L*, a*, b*
                                  </span>
                                </div>
                                <p className="text-[11px] text-slate-600">
                                  Digite as coordenadas analíticas aferidas no visor do espectrofotômetro:
                                </p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-0.5">
                                  {/* Lado Direito */}
                                  <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-200 space-y-2">
                                    <span className="font-bold text-slate-800 text-xs block">
                                      Hemi-arco Direito / Dente Teste A
                                    </span>
                                    <div className="grid grid-cols-3 gap-2">
                                      <div>
                                        <label className="block text-[10px] font-bold text-slate-600 mb-0.5">L* (0-100)</label>
                                        <input
                                          type="number"
                                          step="0.01"
                                          placeholder="Ex: 78.4"
                                          value={colorAssessment.easyshade?.rightL ?? ''}
                                          onChange={(e) => {
                                            const val = e.target.value === '' ? null : parseFloat(e.target.value);
                                            setColorAssessment((prev) => ({
                                              ...prev,
                                              easyshade: {
                                                ...(prev.easyshade || { rightA: null, rightB: null, leftL: null, leftA: null, leftB: null }),
                                                rightL: val,
                                              },
                                            }));
                                          }}
                                          className="w-full px-2 py-1.5 border border-slate-300 rounded-lg text-xs bg-white font-mono focus:ring-2 focus:ring-emerald-500"
                                        />
                                      </div>
                                      <div>
                                        <label className="block text-[10px] font-bold text-slate-600 mb-0.5">a* (-50 a +50)</label>
                                        <input
                                          type="number"
                                          step="0.01"
                                          placeholder="Ex: 1.2"
                                          value={colorAssessment.easyshade?.rightA ?? ''}
                                          onChange={(e) => {
                                            const val = e.target.value === '' ? null : parseFloat(e.target.value);
                                            setColorAssessment((prev) => ({
                                              ...prev,
                                              easyshade: {
                                                ...(prev.easyshade || { rightL: null, rightB: null, leftL: null, leftA: null, leftB: null }),
                                                rightA: val,
                                              },
                                            }));
                                          }}
                                          className="w-full px-2 py-1.5 border border-slate-300 rounded-lg text-xs bg-white font-mono focus:ring-2 focus:ring-emerald-500"
                                        />
                                      </div>
                                      <div>
                                        <label className="block text-[10px] font-bold text-slate-600 mb-0.5">b* (-50 a +50)</label>
                                        <input
                                          type="number"
                                          step="0.01"
                                          placeholder="Ex: 18.5"
                                          value={colorAssessment.easyshade?.rightB ?? ''}
                                          onChange={(e) => {
                                            const val = e.target.value === '' ? null : parseFloat(e.target.value);
                                            setColorAssessment((prev) => ({
                                              ...prev,
                                              easyshade: {
                                                ...(prev.easyshade || { rightL: null, rightA: null, leftL: null, leftA: null, leftB: null }),
                                                rightB: val,
                                              },
                                            }));
                                          }}
                                          className="w-full px-2 py-1.5 border border-slate-300 rounded-lg text-xs bg-white font-mono focus:ring-2 focus:ring-emerald-500"
                                        />
                                      </div>
                                    </div>
                                  </div>

                                  {/* Lado Esquerdo */}
                                  <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-200 space-y-2">
                                    <span className="font-bold text-slate-800 text-xs block">
                                      Hemi-arco Esquerdo / Dente Teste B
                                    </span>
                                    <div className="grid grid-cols-3 gap-2">
                                      <div>
                                        <label className="block text-[10px] font-bold text-slate-600 mb-0.5">L* (0-100)</label>
                                        <input
                                          type="number"
                                          step="0.01"
                                          placeholder="Ex: 78.2"
                                          value={colorAssessment.easyshade?.leftL ?? ''}
                                          onChange={(e) => {
                                            const val = e.target.value === '' ? null : parseFloat(e.target.value);
                                            setColorAssessment((prev) => ({
                                              ...prev,
                                              easyshade: {
                                                ...(prev.easyshade || { rightL: null, rightA: null, rightB: null, leftA: null, leftB: null }),
                                                leftL: val,
                                              },
                                            }));
                                          }}
                                          className="w-full px-2 py-1.5 border border-slate-300 rounded-lg text-xs bg-white font-mono focus:ring-2 focus:ring-emerald-500"
                                        />
                                      </div>
                                      <div>
                                        <label className="block text-[10px] font-bold text-slate-600 mb-0.5">a* (-50 a +50)</label>
                                        <input
                                          type="number"
                                          step="0.01"
                                          placeholder="Ex: 1.1"
                                          value={colorAssessment.easyshade?.leftA ?? ''}
                                          onChange={(e) => {
                                            const val = e.target.value === '' ? null : parseFloat(e.target.value);
                                            setColorAssessment((prev) => ({
                                              ...prev,
                                              easyshade: {
                                                ...(prev.easyshade || { rightL: null, rightA: null, rightB: null, leftL: null, leftB: null }),
                                                leftA: val,
                                              },
                                            }));
                                          }}
                                          className="w-full px-2 py-1.5 border border-slate-300 rounded-lg text-xs bg-white font-mono focus:ring-2 focus:ring-emerald-500"
                                        />
                                      </div>
                                      <div>
                                        <label className="block text-[10px] font-bold text-slate-600 mb-0.5">b* (-50 a +50)</label>
                                        <input
                                          type="number"
                                          step="0.01"
                                          placeholder="Ex: 18.3"
                                          value={colorAssessment.easyshade?.leftB ?? ''}
                                          onChange={(e) => {
                                            const val = e.target.value === '' ? null : parseFloat(e.target.value);
                                            setColorAssessment((prev) => ({
                                              ...prev,
                                              easyshade: {
                                                ...(prev.easyshade || { rightL: null, rightA: null, rightB: null, leftL: null, leftA: null }),
                                                leftB: val,
                                              },
                                            }));
                                          }}
                                          className="w-full px-2 py-1.5 border border-slate-300 rounded-lg text-xs bg-white font-mono focus:ring-2 focus:ring-emerald-500"
                                        />
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            )}

                            {/* Feedback Clínico e Bioestatístico em Tempo Real */}
                            {currentSessionForm.sessionNumber === 1 ? (
                              <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl text-center text-xs text-amber-900 flex items-center justify-center gap-2">
                                <Info className="w-4 h-4 text-amber-600 shrink-0" />
                                <span>
                                  <strong>Linha de Base (Baseline):</strong> A cor aferida nesta Sessão 1 será salva como o padrão inicial de referência para o cálculo automático de eficácia clareadora (ΔSGU e ΔE*) nas próximas sessões.
                                </span>
                              </div>
                            ) : (
                              (() => {
                                const bSess = currentSessionParticipant?.sessions?.find((s) => s.sessionNumber === 1);
                                const bColor = bSess ? parseColorAssessmentData(bSess.notes) : null;

                                // VITA Classical
                                const bSguR = bSess?.shadeRight ? getVitaSGU(bSess.shadeRight) : (bColor?.vitaClassical?.sguRight ?? 0);
                                const bSguL = bSess?.shadeLeft ? getVitaSGU(bSess.shadeLeft) : (bColor?.vitaClassical?.sguLeft ?? 0);
                                const bShadeR = bSess?.shadeRight || bColor?.vitaClassical?.shadeRight || '';
                                const bShadeL = bSess?.shadeLeft || bColor?.vitaClassical?.shadeLeft || '';
                                const curSguR = colorAssessment.vitaClassical?.sguRight ?? (currentSessionForm.shadeRight ? getVitaSGU(currentSessionForm.shadeRight) : 0);
                                const curSguL = colorAssessment.vitaClassical?.sguLeft ?? (currentSessionForm.shadeLeft ? getVitaSGU(currentSessionForm.shadeLeft) : 0);
                                const curShadeR = colorAssessment.vitaClassical?.shadeRight || currentSessionForm.shadeRight || '';
                                const curShadeL = colorAssessment.vitaClassical?.shadeLeft || currentSessionForm.shadeLeft || '';
                                const deltaClassR = (bSguR > 0 && curSguR > 0) ? (bSguR - curSguR) : null;
                                const deltaClassL = (bSguL > 0 && curSguL > 0) ? (bSguL - curSguL) : null;

                                // VITA 3D
                                const b3dR = bColor?.vita3D?.sguRight ?? 0;
                                const b3dL = bColor?.vita3D?.sguLeft ?? 0;
                                const b3dLabelR = bColor?.vita3D?.labelRight || '';
                                const b3dLabelL = bColor?.vita3D?.labelLeft || '';
                                const cur3dR = colorAssessment.vita3D?.sguRight ?? 0;
                                const cur3dL = colorAssessment.vita3D?.sguLeft ?? 0;
                                const cur3dLabelR = colorAssessment.vita3D?.labelRight || '';
                                const cur3dLabelL = colorAssessment.vita3D?.labelLeft || '';
                                const delta3dR = (b3dR > 0 && cur3dR > 0) ? (b3dR - cur3dR) : null;
                                const delta3dL = (b3dL > 0 && cur3dL > 0) ? (b3dL - cur3dL) : null;

                                // Easyshade
                                const bEasyR = bColor?.easyshade?.rightL !== undefined && bColor?.easyshade?.rightL !== null ? bColor.easyshade : null;
                                const bEasyL = bColor?.easyshade?.leftL !== undefined && bColor?.easyshade?.leftL !== null ? bColor.easyshade : null;
                                const curEasyR = colorAssessment.easyshade?.rightL !== undefined && colorAssessment.easyshade?.rightL !== null ? colorAssessment.easyshade : null;
                                const curEasyL = colorAssessment.easyshade?.leftL !== undefined && colorAssessment.easyshade?.leftL !== null ? colorAssessment.easyshade : null;

                                let deltaEasyR: { dE: number; dL: number; db: number } | null = null;
                                if (bEasyR?.rightL != null && curEasyR?.rightL != null) {
                                  const dL = Number(curEasyR.rightL) - Number(bEasyR.rightL);
                                  const da = Number(curEasyR.rightA ?? 0) - Number(bEasyR.rightA ?? 0);
                                  const db = Number(curEasyR.rightB ?? 0) - Number(bEasyR.rightB ?? 0);
                                  deltaEasyR = {
                                    dE: Number(Math.sqrt(dL * dL + da * da + db * db).toFixed(2)),
                                    dL: Number(dL.toFixed(2)),
                                    db: Number(db.toFixed(2)),
                                  };
                                }

                                let deltaEasyL: { dE: number; dL: number; db: number } | null = null;
                                if (bEasyL?.leftL != null && curEasyL?.leftL != null) {
                                  const dL = Number(curEasyL.leftL) - Number(bEasyL.leftL);
                                  const da = Number(curEasyL.leftA ?? 0) - Number(bEasyL.leftA ?? 0);
                                  const db = Number(curEasyL.leftB ?? 0) - Number(bEasyL.leftB ?? 0);
                                  deltaEasyL = {
                                    dE: Number(Math.sqrt(dL * dL + da * da + db * db).toFixed(2)),
                                    dL: Number(dL.toFixed(2)),
                                    db: Number(db.toFixed(2)),
                                  };
                                }

                                const hasAnyDelta = deltaClassR !== null || deltaClassL !== null || delta3dR !== null || delta3dL !== null || deltaEasyR !== null || deltaEasyL !== null;

                                return (
                                  <div className="p-4 bg-gradient-to-br from-emerald-50/90 via-teal-50/70 to-blue-50/90 border-2 border-emerald-300 rounded-2xl space-y-3 shadow-xs">
                                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-200/80 pb-2">
                                      <div className="flex items-center gap-2">
                                        <div className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center shadow-xs">
                                          <Sparkles className="w-4 h-4" />
                                        </div>
                                        <div>
                                          <span className="font-bold text-emerald-950 text-xs block">
                                            Evolução do Clareamento em Tempo Real (vs. Sessão 1 Baseline)
                                          </span>
                                          <span className="text-[10px] text-emerald-800">
                                            Cálculo imediato de eficácia para acompanhamento clínico na cadeira
                                          </span>
                                        </div>
                                      </div>
                                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-600 text-white shadow-2xs">
                                        Bioestatística Imediata
                                      </span>
                                    </div>

                                    {!bSess ? (
                                      <p className="text-[11px] text-slate-500 italic">
                                        Sessão 1 (Baseline) ainda não registrada para este paciente. Os deltas de clareamento serão exibidos assim que a Linha de Base for salva.
                                      </p>
                                    ) : !hasAnyDelta ? (
                                      <p className="text-[11px] text-slate-600">
                                        Selecione a cor atual nos modelos acima para visualizar a variação de clareamento instantânea em relação à Sessão 1.
                                      </p>
                                    ) : (
                                      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-0.5">
                                        {/* Card VITA Classical */}
                                        {activeModels.includes('VITA_CLASSICAL') && (
                                          <div className="bg-white/95 p-3 rounded-xl border border-emerald-200/90 shadow-2xs space-y-2">
                                            <div className="flex items-center justify-between">
                                              <span className="text-[10px] uppercase font-bold text-slate-600">VITA Classical</span>
                                              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900">ΔSGU (1-16)</span>
                                            </div>
                                            <div className="space-y-1 text-xs">
                                              <div className="flex items-center justify-between bg-slate-50 px-2 py-1 rounded-md">
                                                <span className="text-slate-600 text-[11px]">Dir (13-11):</span>
                                                {deltaClassR !== null ? (
                                                  <span className={`font-mono font-bold ${deltaClassR > 0 ? 'text-emerald-700' : deltaClassR === 0 ? 'text-slate-600' : 'text-rose-600'}`}>
                                                    {deltaClassR > 0 ? `+${deltaClassR}` : deltaClassR} tons ({bShadeR} → {curShadeR})
                                                  </span>
                                                ) : <span className="text-slate-400">Pendente</span>}
                                              </div>
                                              <div className="flex items-center justify-between bg-slate-50 px-2 py-1 rounded-md">
                                                <span className="text-slate-600 text-[11px]">Esq (21-23):</span>
                                                {deltaClassL !== null ? (
                                                  <span className={`font-mono font-bold ${deltaClassL > 0 ? 'text-emerald-700' : deltaClassL === 0 ? 'text-slate-600' : 'text-rose-600'}`}>
                                                    {deltaClassL > 0 ? `+${deltaClassL}` : deltaClassL} tons ({bShadeL} → {curShadeL})
                                                  </span>
                                                ) : <span className="text-slate-400">Pendente</span>}
                                              </div>
                                            </div>
                                          </div>
                                        )}

                                        {/* Card VITA 3D */}
                                        {activeModels.includes('VITA_3D') && (
                                          <div className="bg-white/95 p-3 rounded-xl border border-indigo-200/90 shadow-2xs space-y-2">
                                            <div className="flex items-center justify-between">
                                              <span className="text-[10px] uppercase font-bold text-indigo-900">VITA 3D-MASTER</span>
                                              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-900">ΔSGU 3D (1-29)</span>
                                            </div>
                                            <div className="space-y-1 text-xs">
                                              <div className="flex items-center justify-between bg-indigo-50/50 px-2 py-1 rounded-md">
                                                <span className="text-slate-600 text-[11px]">Dir (13-11):</span>
                                                {delta3dR !== null ? (
                                                  <span className={`font-mono font-bold ${delta3dR > 0 ? 'text-emerald-700' : delta3dR === 0 ? 'text-slate-600' : 'text-rose-600'}`}>
                                                    {delta3dR > 0 ? `+${delta3dR}` : delta3dR} níveis ({b3dLabelR || `SGU ${b3dR}`} → {cur3dLabelR || `SGU ${cur3dR}`})
                                                  </span>
                                                ) : <span className="text-slate-400">Pendente</span>}
                                              </div>
                                              <div className="flex items-center justify-between bg-indigo-50/50 px-2 py-1 rounded-md">
                                                <span className="text-slate-600 text-[11px]">Esq (21-23):</span>
                                                {delta3dL !== null ? (
                                                  <span className={`font-mono font-bold ${delta3dL > 0 ? 'text-emerald-700' : delta3dL === 0 ? 'text-slate-600' : 'text-rose-600'}`}>
                                                    {delta3dL > 0 ? `+${delta3dL}` : delta3dL} níveis ({b3dLabelL || `SGU ${b3dL}`} → {cur3dLabelL || `SGU ${cur3dL}`})
                                                  </span>
                                                ) : <span className="text-slate-400">Pendente</span>}
                                              </div>
                                            </div>
                                          </div>
                                        )}

                                        {/* Card Easyshade */}
                                        {activeModels.includes('VITA_EASYSHADE') && (
                                          <div className="bg-white/95 p-3 rounded-xl border border-teal-200/90 shadow-2xs space-y-2">
                                            <div className="flex items-center justify-between">
                                              <span className="text-[10px] uppercase font-bold text-teal-900">Easyshade</span>
                                              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-teal-100 text-teal-900">ΔE* & ΔL* CIELAB</span>
                                            </div>
                                            <div className="space-y-1 text-xs">
                                              <div className="flex items-center justify-between bg-teal-50/50 px-2 py-1 rounded-md">
                                                <span className="text-slate-600 text-[11px]">Dir (13-11):</span>
                                                {deltaEasyR !== null ? (
                                                  <span className="font-mono font-bold text-teal-900 text-[11px]">
                                                    ΔE* = <strong className="text-emerald-700 text-xs">{deltaEasyR.dE}</strong> (ΔL*: {deltaEasyR.dL > 0 ? `+${deltaEasyR.dL}` : deltaEasyR.dL}, Δb*: {deltaEasyR.db})
                                                  </span>
                                                ) : <span className="text-slate-400">Pendente</span>}
                                              </div>
                                              <div className="flex items-center justify-between bg-teal-50/50 px-2 py-1 rounded-md">
                                                <span className="text-slate-600 text-[11px]">Esq (21-23):</span>
                                                {deltaEasyL !== null ? (
                                                  <span className="font-mono font-bold text-teal-900 text-[11px]">
                                                    ΔE* = <strong className="text-emerald-700 text-xs">{deltaEasyL.dE}</strong> (ΔL*: {deltaEasyL.dL > 0 ? `+${deltaEasyL.dL}` : deltaEasyL.dL}, Δb*: {deltaEasyL.db})
                                                  </span>
                                                ) : <span className="text-slate-400">Pendente</span>}
                                              </div>
                                            </div>
                                          </div>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                );
                              })()
                            )}
                          </div>
                        );
                      })()}

                      {/* Checagem de Tecidos e Critérios de Manutenção */}
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5 text-slate-600 text-[11px]">
                        <span className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Confirmação pré-procedimento:</span>
                        </span>
                        <p className="leading-relaxed">
                          • Ausência de contraindicações imediatas ou dor aguda espontânea impeditiva antes do atendimento.<br />
                          • Tecidos moles (mucosa jugal, lábios e margem gengival) avaliados e aptos para a intervenção clínica.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* ===================== PASSO 2: EXECUÇÃO CLÍNICA & CRONÔMETRO ===================== */}
                  {sessionStep === 2 && (
                    <div className="space-y-4 animate-fadeIn">
                      <div className="flex items-center gap-2 text-slate-900 font-bold text-sm border-b border-slate-100 pb-2">
                        <Clock className="w-4 h-4 text-blue-600" />
                        <span>Etapa 2: {isInterventionSession ? 'Execução do procedimento clínico' : 'Avaliação clínica e protocolo'}</span>
                      </div>

                      {/* Checklist Clínico Dinâmico Adaptado à Sessão */}
                      <div className="p-3.5 bg-blue-50/60 border border-blue-200 rounded-2xl space-y-2 text-xs">
                        <span className="font-bold text-blue-950 flex items-center justify-between">
                          <span className="flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" />
                            <span>Etapas padronizadas ({protoSession?.name || 'Procedimento clínico'}):</span>
                          </span>
                        </span>
                        <ul className="space-y-1.5 text-[11px] text-blue-900">
                          {((protoSession?.clinicalChecklist && protoSession.clinicalChecklist.length > 0)
                            ? protoSession.clinicalChecklist
                            : [
                                'Anti-sepsia e isolamento adequado do campo operatório',
                                'Execução minuciosa conforme protocolo de pesquisa aprovado',
                                'Checagem imediata pós-intervenção e higienização',
                              ]
                          ).map((item, idx) => (
                            <li key={idx} className="flex items-start gap-2">
                              <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      {/* Módulos Clínicos Especiais Ativos nesta Sessão */}
                      {protoSession?.clinicalModules?.edemaTrismus && (
                        <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl space-y-1 text-xs text-amber-950">
                          <span className="font-bold flex items-center gap-1.5">
                            <span>📏</span>
                            <span>Módulo cirúrgico: Avaliação de edema e abertura bucal (trismo)</span>
                          </span>
                          <p className="text-[11px] text-amber-800">
                            Aferir distância interincisal máxima e inspecionar contorno facial para documentar na ficha clínica.
                          </p>
                        </div>
                      )}

                      {protoSession?.clinicalModules?.fdiCriteria && (
                        <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-xl space-y-1 text-xs text-indigo-950">
                          <span className="font-bold flex items-center gap-1.5">
                            <span>💎</span>
                            <span>Módulo restaurador: Critérios clínicos FDI</span>
                          </span>
                          <p className="text-[11px] text-indigo-800">
                            Exame sistemático de Estética (brilho, translucidez), Função (fratura, retenção, contorno) e Biologia (resposta pulpar, mancha marginal).
                          </p>
                        </div>
                      )}

                      {protoSession?.clinicalModules?.percussionPalpation && (
                        <div className="p-3 bg-rose-50/70 border border-rose-200 rounded-xl space-y-1 text-xs text-rose-950">
                          <span className="font-bold flex items-center gap-1.5">
                            <span>🔨</span>
                            <span>Módulo endodôntico: Testes de percussão e palpação</span>
                          </span>
                          <p className="text-[11px] text-rose-800">
                            Testes periapicais de percussão vertical/horizontal e palpação do fundo de vestíbulo para acompanhamento biológico.
                          </p>
                        </div>
                      )}

                      {/* Cronômetro Clínico Integrado (Exibido se configurado na sessão) */}
                      {hasTimer && (
                        <div className="p-5 bg-gradient-to-br from-slate-900 to-indigo-950 rounded-2xl text-white space-y-3.5 shadow-md text-center">
                          <div className="flex items-center justify-between text-xs text-slate-300">
                            <span className="font-semibold flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5 text-blue-400" />
                              <span>Cronômetro clínico do atendimento</span>
                            </span>
                            <span className="text-[10px] text-slate-400">
                              {gelTimerRunning ? 'Cronometrando...' : 'Pausado'}
                            </span>
                          </div>

                          {/* Display Digital */}
                          <div className="py-2">
                            <span className="font-mono font-black text-4xl sm:text-5xl tracking-widest text-emerald-400">
                              {formatTimer(gelTimerSeconds)}
                            </span>
                          </div>

                          {/* Controles do Cronômetro */}
                          <div className="flex items-center justify-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => setGelTimerRunning(!gelTimerRunning)}
                              className={`px-4 py-2 rounded-xl font-bold text-xs transition inline-flex items-center gap-1.5 cursor-pointer shadow-xs ${
                                gelTimerRunning
                                  ? 'bg-amber-500 hover:bg-amber-600 text-white'
                                  : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                              }`}
                            >
                              {gelTimerRunning ? (
                                <>
                                  <Pause className="w-3.5 h-3.5 fill-current" />
                                  <span>Pausar tempo</span>
                                </>
                              ) : (
                                <>
                                  <Play className="w-3.5 h-3.5 fill-current" />
                                  <span>Iniciar tempo</span>
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setGelTimerRunning(false);
                                setGelTimerSeconds(0);
                              }}
                              className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold transition inline-flex items-center gap-1 cursor-pointer"
                              title="Zerar cronômetro"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Zerar</span>
                            </button>
                          </div>

                          {/* Atalhos de Minutos */}
                          <div className="flex justify-center gap-2 pt-1 text-[10px] flex-wrap">
                            <button
                              type="button"
                              onClick={() => setGelTimerSeconds(10 * 60)}
                              className="px-2.5 py-1 bg-white/10 hover:bg-white/20 rounded-lg text-slate-200 transition"
                            >
                              +10 min
                            </button>
                            <button
                              type="button"
                              onClick={() => setGelTimerSeconds(15 * 60)}
                              className="px-2.5 py-1 bg-white/10 hover:bg-white/20 rounded-lg text-slate-200 transition"
                            >
                              +15 min
                            </button>
                            <button
                              type="button"
                              onClick={() => setGelTimerSeconds(30 * 60)}
                              className="px-2.5 py-1 bg-white/10 hover:bg-white/20 rounded-lg text-slate-200 transition"
                            >
                              +30 min
                            </button>
                            <button
                              type="button"
                              onClick={() => setGelTimerSeconds(45 * 60)}
                              className="px-2.5 py-1 bg-white/10 hover:bg-white/20 rounded-lg text-slate-200 transition"
                            >
                              +45 min
                            </button>
                            <button
                              type="button"
                              onClick={() => setGelTimerSeconds(60 * 60)}
                              className="px-2.5 py-1 bg-white/10 hover:bg-white/20 rounded-lg text-slate-200 transition"
                            >
                              +60 min
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Observações da Intervenção */}
                      <div>
                        <label className="block font-bold text-slate-700 uppercase tracking-wider text-[11px] mb-1">
                          Intercorrências durante o procedimento (opcional):
                        </label>
                        <input
                          type="text"
                          value={currentSessionForm.adverseEvents}
                          onChange={(e) =>
                            setCurrentSessionForm({ ...currentSessionForm, adverseEvents: e.target.value })
                          }
                          placeholder="Ex: Leve desconforto térmico, sangramento local controlado, tempo de polimerização extra..."
                          className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        />
                      </div>
                    </div>
                  )}

                  {/* ===================== PASSO 3: DESFECHOS CLÍNICOS & ECRF ===================== */}
                  {sessionStep === 3 && (
                    <div className="space-y-4 animate-fadeIn">
                      <div className="flex items-center gap-2 text-slate-900 font-bold text-sm border-b border-slate-100 pb-2">
                        <Zap className="w-4 h-4 text-blue-600" />
                        <span>Etapa 3: Desfechos clínicos e formulários eCRF do estudo</span>
                      </div>

                      {/* Sensibilidade Imediata EVA 0h na Cadeira (Quando Ativo no Protocolo) */}
                      {hasPainVAS && (
                        <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3 shadow-2xs">
                          <div className="flex justify-between items-center">
                            <span className="font-bold text-slate-800 text-xs inline-flex items-center gap-1.5">
                              <Zap className="w-4 h-4 text-amber-500" />
                              <span>Dor ou sensibilidade imediata no consultório (escala EVA: 0 - 10)</span>
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 leading-relaxed">
                            Solicite ao voluntário que deslize o marcador na linha até o ponto que melhor represente o nível de dor ou sensibilidade sentida no momento.
                          </p>

                          <div className="py-2 px-1 space-y-2">
                            <input
                              type="range"
                              min="0"
                              max="10"
                              step="0.1"
                              value={currentSessionForm.painScore0h}
                              onChange={(e) =>
                                setCurrentSessionForm({
                                  ...currentSessionForm,
                                  painScore0h: parseFloat(parseFloat(e.target.value).toFixed(1)),
                                })
                              }
                              className="w-full h-3 bg-slate-200 border border-slate-300 rounded-lg appearance-none cursor-pointer accent-blue-600 focus:outline-none"
                            />
                            <div className="flex justify-between items-start text-xs pt-1 px-1">
                              <div className="text-left max-w-[140px]">
                                <span className="block font-bold text-slate-800">Nenhuma dor (0.0)</span>
                                <span className="text-[10px] text-slate-400 leading-tight block">Ausência total de sensibilidade</span>
                              </div>
                              <div className="flex items-center gap-1.5 justify-center">
                                <button
                                  type="button"
                                  onClick={() => setCurrentSessionForm({
                                    ...currentSessionForm,
                                    painScore0h: Math.max(0, parseFloat((currentSessionForm.painScore0h - 0.5).toFixed(1))),
                                  })}
                                  className="w-6 h-6 rounded-md bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-xs flex items-center justify-center cursor-pointer"
                                  title="Diminuir 0.5"
                                >
                                  -
                                </button>
                                <div className="text-center font-mono font-bold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-md border border-blue-200 text-xs shadow-2xs">
                                  Score: {currentSessionForm.painScore0h.toFixed(1)}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setCurrentSessionForm({
                                    ...currentSessionForm,
                                    painScore0h: Math.min(10, parseFloat((currentSessionForm.painScore0h + 0.5).toFixed(1))),
                                  })}
                                  className="w-6 h-6 rounded-md bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-xs flex items-center justify-center cursor-pointer"
                                  title="Aumentar 0.5"
                                >
                                  +
                                </button>
                              </div>
                              <div className="text-right max-w-[140px]">
                                <span className="block font-bold text-slate-800">Pior dor possível (10.0)</span>
                                <span className="text-[10px] text-slate-400 leading-tight block">Intensidade máxima suportável</span>
                              </div>
                            </div>

                            {/* Seletor Rápido de Números Inteiros (Pills de Acesso Rápido para Luva / Touch) */}
                            <div className="pt-1.5 border-t border-slate-200/80">
                              <div className="flex items-center justify-between mb-1 text-[10px] text-slate-500">
                                <span>Acesso rápido com toque:</span>
                                <span>0 a 10</span>
                              </div>
                              <div className="flex items-center justify-between gap-1 overflow-x-auto pb-0.5">
                                {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => {
                                  const isSel = Math.round(currentSessionForm.painScore0h) === num;
                                  return (
                                    <button
                                      key={num}
                                      type="button"
                                      onClick={() => setCurrentSessionForm({
                                        ...currentSessionForm,
                                        painScore0h: num,
                                      })}
                                      className={`flex-1 h-7 rounded-lg text-xs font-bold transition flex items-center justify-center cursor-pointer ${
                                        isSel
                                          ? 'bg-blue-600 text-white shadow-2xs scale-105 ring-1 ring-blue-600'
                                          : 'bg-white border border-slate-200 hover:bg-slate-100 text-slate-700'
                                      }`}
                                    >
                                      {num}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Exame de Tecidos Moles / Margem / Alvéolo (Quando Ativo no Protocolo) */}
                      {hasSoftTissueExam && (
                        <div>
                          <label className="block font-bold text-slate-700 uppercase tracking-wider text-[11px] mb-1.5">
                            Exame de Tecidos Moles / Margem Gengival / Alvéolo / Ferida Operatória:
                          </label>
                          <div className="grid grid-cols-2 gap-2">
                            {[
                              { val: 'Ausente', title: 'Ausente', desc: 'Tecidos sadios, mucosa íntegra e hemostasia normal' },
                              { val: 'Leve', title: 'Leve', desc: 'Hiperemia discreta, eritema transitório' },
                              { val: 'Moderada', title: 'Moderada', desc: 'Eritema acentuado, edema localizado ou branqueamento' },
                              { val: 'Severa', title: 'Severa', desc: 'Ulceração, sangramento persistente ou queimação intensa' },
                            ].map((item) => {
                              const isSelected = currentSessionForm.gingivalIrritation === item.val;
                              return (
                                <button
                                  key={item.val}
                                  type="button"
                                  onClick={() =>
                                    setCurrentSessionForm({
                                      ...currentSessionForm,
                                      gingivalIrritation: item.val,
                                    })
                                  }
                                  className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                                    isSelected
                                      ? 'bg-blue-50 border-blue-500 text-blue-900 shadow-2xs ring-1 ring-blue-500'
                                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                  }`}
                                >
                                  <span className="block font-bold text-xs">{item.title}</span>
                                  <span className="block text-[10px] text-slate-500 mt-0.5">{item.desc}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Fichas de eCRF e Questionários Específicos Deste Estudo */}
                      {projectFormsWithQuestions.length > 0 && (
                        <div className="pt-2 border-t border-slate-200 space-y-4">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-slate-900 text-xs inline-flex items-center gap-1.5">
                              <ClipboardList className="w-4 h-4 text-blue-600" />
                              <span>Fichas eCRF Vinculadas ao Estudo ({projectFormsWithQuestions.length})</span>
                            </span>
                            <span className="text-[10px] text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-full font-bold">
                              Preenchimento Clínico
                            </span>
                          </div>

                          <div className="space-y-4">
                            {projectFormsWithQuestions.map((form) => (
                              <div key={form.id} className="p-4 bg-slate-50/80 border border-slate-200 rounded-2xl space-y-3.5 shadow-2xs">
                                <div>
                                  <h4 className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                                    <FileText className="w-3.5 h-3.5 text-blue-600" />
                                    <span>{form.title}</span>
                                  </h4>
                                  {form.description && (
                                    <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                                      {form.description}
                                    </p>
                                  )}
                                </div>

                                <div className="space-y-3 pt-1">
                                  {form.parsedQuestions.map((q: any, qIdx: number) => {
                                    const currentVal = sessionFormAnswers[form.id]?.[q.id] ?? '';

                                    return (
                                      <div key={q.id || qIdx} className="bg-white p-3 rounded-xl border border-slate-200/90 shadow-2xs space-y-2">
                                        <div className="flex items-start justify-between gap-2">
                                          <label className="font-bold text-slate-800 text-xs leading-snug">
                                            {q.title || q.label || `Pergunta ${qIdx + 1}`}
                                            {q.required && <span className="text-red-500 ml-1">*</span>}
                                          </label>
                                          {q.type && (
                                            <span className="text-[9px] uppercase tracking-wider font-bold px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 shrink-0 font-mono">
                                              {q.type}
                                            </span>
                                          )}
                                        </div>

                                        {q.description && (
                                          <p className="text-[10px] text-slate-500 leading-tight">
                                            {q.description}
                                          </p>
                                        )}

                                        {/* Input conforme o tipo da questão */}
                                        {q.type === 'boolean' ? (
                                          <div className="flex gap-2">
                                            {['Sim', 'Não'].map((opt) => {
                                              const isSel = currentVal === opt || currentVal === (opt === 'Sim');
                                              return (
                                                <button
                                                  key={opt}
                                                  type="button"
                                                  onClick={() => handleSetSessionFormAnswer(form.id, String(q.id), opt)}
                                                  className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-bold transition border cursor-pointer ${
                                                    isSel
                                                      ? opt === 'Sim'
                                                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                                                        : 'bg-rose-600 text-white border-rose-600 shadow-2xs'
                                                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                                                  }`}
                                                >
                                                  {opt}
                                                </button>
                                              );
                                            })}
                                          </div>
                                        ) : q.type === 'vas' ? (
                                          <div className="space-y-1.5 pt-1">
                                            <div className="flex justify-between items-center text-xs">
                                              <span className="text-[11px] text-slate-500 font-medium">{q.minLabel || 'Sem dor'}</span>
                                              <span className="font-mono font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md border border-blue-200 text-xs">
                                                {currentVal !== '' ? currentVal : '0.0'} / 10
                                              </span>
                                              <span className="text-[11px] text-slate-500 font-medium">{q.maxLabel || 'Pior dor'}</span>
                                            </div>
                                            <input
                                              type="range"
                                              min="0"
                                              max="10"
                                              step="0.1"
                                              value={currentVal !== '' ? currentVal : 0}
                                              onChange={(e) => handleSetSessionFormAnswer(form.id, String(q.id), parseFloat(parseFloat(e.target.value).toFixed(1)))}
                                              className="w-full h-2.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                                            />
                                          </div>
                                        ) : (q.type === 'choice' || q.type === 'likert') && Array.isArray(q.options) && q.options.length > 0 ? (
                                          <div className="flex flex-wrap gap-1.5 pt-1">
                                            {q.options.map((opt: any, optIdx: number) => {
                                              const optVal = typeof opt === 'string' ? opt : opt.value ?? opt.label;
                                              const optLabel = typeof opt === 'string' ? opt : opt.label ?? opt.value;
                                              const isSel = String(currentVal) === String(optVal) || String(currentVal) === String(optLabel);

                                              return (
                                                <button
                                                  key={optIdx}
                                                  type="button"
                                                  onClick={() => handleSetSessionFormAnswer(form.id, String(q.id), optVal)}
                                                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition border cursor-pointer ${
                                                    isSel
                                                      ? 'bg-blue-600 text-white border-blue-600 shadow-2xs ring-1 ring-blue-600'
                                                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 hover:border-slate-300'
                                                  }`}
                                                >
                                                  {optLabel}
                                                </button>
                                              );
                                            })}
                                          </div>
                                        ) : q.type === 'number' ? (
                                          <input
                                            type="number"
                                            value={currentVal}
                                            onChange={(e) => handleSetSessionFormAnswer(form.id, String(q.id), e.target.value)}
                                            placeholder="Digite o valor numérico..."
                                            className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white text-slate-800 font-mono focus:ring-2 focus:ring-blue-500 focus:outline-none"
                                          />
                                        ) : (
                                          <input
                                            type="text"
                                            value={currentVal}
                                            onChange={(e) => handleSetSessionFormAnswer(form.id, String(q.id), e.target.value)}
                                            placeholder="Digite a resposta ou observação..."
                                            className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white text-slate-800 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                                          />
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Aviso sobre os Diários de 1h, 24h e 48h */}
                      <div className="p-3.5 bg-blue-50/70 border border-blue-200 rounded-2xl flex items-start gap-2.5 text-xs text-blue-900">
                        <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                        <div className="space-y-0.5 text-[11px]">
                          <strong className="block font-bold">Relatos Pós-Operatórios (1h, 24h, 48h):</strong>
                          <p className="text-blue-800 leading-relaxed">
                            Serão respondidos exclusivamente pelo voluntário no celular pelo <strong>Portal do Paciente</strong>. O sistema sincronizará os dados automaticamente no banco do estudo.
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* ===================== PASSO 4: CONCLUSÃO & DIÁRIO ===================== */}
                  {sessionStep === 4 && (
                    <div className="space-y-4 animate-fadeIn">
                      <div className="flex items-center gap-2 text-slate-900 font-bold text-sm border-b border-slate-100 pb-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        <span>Etapa 4: Equipe responsável e envio do diário ao paciente</span>
                      </div>

                      {/* Operador e Avaliador Cegado */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block font-bold text-slate-700 uppercase tracking-wider text-[11px] mb-1">
                            Pesquisador(a) Operador(a)
                          </label>
                          <select
                            value={currentSessionForm.operatorName}
                            onChange={(e) =>
                              setCurrentSessionForm({ ...currentSessionForm, operatorName: e.target.value })
                            }
                            className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white text-slate-800 font-semibold focus:ring-2 focus:ring-blue-500 focus:outline-none"
                          >
                            <option value="">Selecione o(a) operador(a)...</option>
                            {(project?.members || []).map((m) => (
                              <option key={m.id} value={m.user.name}>
                                {m.user.name} ({m.role === 'OPERATOR' ? 'Operador(a)' : m.role === 'COORDINATOR' ? 'Coordenador(a)' : m.role === 'CO_ADVISOR' ? 'Co-orientador(a)' : m.role === 'EVALUATOR' ? 'Avaliador(a)' : m.role})
                              </option>
                            ))}
                            {currentSessionForm.operatorName &&
                              !(project?.members || []).some((m) => m.user.name === currentSessionForm.operatorName) && (
                                <option value={currentSessionForm.operatorName}>{currentSessionForm.operatorName}</option>
                              )}
                          </select>
                        </div>

                        <div>
                          <label className="block font-bold text-slate-700 uppercase tracking-wider text-[11px] mb-1">
                            Pesquisador(a) Avaliador(a) Cego(a)
                          </label>
                          <select
                            value={currentSessionForm.evaluatorName}
                            onChange={(e) =>
                              setCurrentSessionForm({
                                ...currentSessionForm,
                                evaluatorName: e.target.value,
                              })
                            }
                            className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white text-slate-800 font-semibold focus:ring-2 focus:ring-blue-500 focus:outline-none"
                          >
                            <option value="">Selecione o(a) avaliador(a)...</option>
                            {(project?.members || []).map((m) => (
                              <option key={m.id} value={m.user.name}>
                                {m.user.name} {m.isBlinded ? '👁️ (Cego)' : ''} ({m.role === 'EVALUATOR' ? 'Avaliador(a)' : m.role === 'COORDINATOR' ? 'Coordenador(a)' : m.role === 'CO_ADVISOR' ? 'Co-orientador(a)' : m.role === 'OPERATOR' ? 'Operador(a)' : m.role})
                              </option>
                            ))}
                            {currentSessionForm.evaluatorName &&
                              !(project?.members || []).some((m) => m.user.name === currentSessionForm.evaluatorName) && (
                                <option value={currentSessionForm.evaluatorName}>{currentSessionForm.evaluatorName}</option>
                              )}
                          </select>
                        </div>
                      </div>

                      {/* Observações Clínicas Adicionais */}
                      <div>
                        <label className="block font-bold text-slate-700 uppercase tracking-wider text-[11px] mb-1">
                          Anotações Clínicas da Consulta:
                        </label>
                        <textarea
                          rows={2}
                          value={currentSessionForm.notes}
                          onChange={(e) =>
                            setCurrentSessionForm({ ...currentSessionForm, notes: e.target.value })
                          }
                          placeholder="Recomendações pós-operatórias dadas ao paciente (cuidados mastigatórios, repouso, higiene), intercorrências ou observações..."
                          className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        />
                      </div>

                      {/* Gestão e Disponibilização de Questionários ao Voluntário */}
                      {currentSessionParticipant && (
                        <div className="space-y-3 pt-2 border-t border-slate-200">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                              <ClipboardList className="w-4 h-4 text-blue-600" />
                              <span>Questionários do estudo para esta consulta:</span>
                            </span>
                            <span className="text-[10px] text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-full font-bold">
                              Opção de disponibilizar
                            </span>
                          </div>

                          <p className="text-[11px] text-slate-600 leading-relaxed">
                            Você pode disponibilizar questionários para o voluntário responder no celular durante ou após esta consulta clínica, ou permitir o acompanhamento domiciliar por tempo pré-definido (ex: clareamento caseiro).
                          </p>

                          {/* Lista de Questionários Cadastrados */}
                          {(!project?.forms || project.forms.length === 0) ? (
                            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-center text-xs text-slate-500">
                              Nenhum questionário cadastrado para este estudo no momento.
                            </div>
                          ) : (
                            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                              {project.forms.map((f) => {
                                const participantSessions = currentSessionParticipant.sessions || [];
                                const unlockedForms = participantSessions.flatMap((s) => parseUnlockMeta(s.notes).unlockedForms);
                                const isUnlocked = unlockedForms.includes(f.id);
                                const isActionLoading = unlockingAction === `form-${f.id}`;
                                const isTimeBased = (f.description || '').toLowerCase().includes('tempo') || (f.description || '').toLowerCase().includes('domiciliar');

                                return (
                                  <div
                                    key={f.id}
                                    className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 text-xs transition ${
                                      isUnlocked
                                        ? 'bg-emerald-50/70 border-emerald-300'
                                        : 'bg-white border-slate-200'
                                    }`}
                                  >
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className="font-bold text-slate-800 truncate">{f.title}</span>
                                        <span
                                          className={`text-[9px] font-bold px-1.5 py-0.2 rounded-full border ${
                                            isTimeBased
                                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                                              : 'bg-blue-50 text-blue-800 border-blue-200'
                                          }`}
                                        >
                                          {isTimeBased ? '⏱️ Domiciliar por tempo' : '🩺 Consulta clínica'}
                                        </span>
                                      </div>
                                    </div>

                                    <div className="shrink-0 flex items-center gap-1.5">
                                      {isUnlocked ? (
                                        <button
                                          type="button"
                                          disabled={isActionLoading}
                                          onClick={() => handleToggleUnlockForm(currentSessionParticipant.id, f.id, 'LOCK_FORM')}
                                          className="px-2 py-1 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg text-[10px] font-bold transition flex items-center space-x-1 cursor-pointer"
                                          title="Bloquear no portal do paciente"
                                        >
                                          <Lock className="w-3 h-3 text-slate-500" />
                                          <span>{isActionLoading ? '...' : 'Bloquear'}</span>
                                        </button>
                                      ) : (
                                        <button
                                          type="button"
                                          disabled={isActionLoading}
                                          onClick={() => handleToggleUnlockForm(currentSessionParticipant.id, f.id, 'UNLOCK_FORM')}
                                          className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[10px] font-bold shadow-2xs transition flex items-center space-x-1 cursor-pointer"
                                          title="Disponibilizar este questionário para resposta imediata no portal do paciente"
                                        >
                                          <Unlock className="w-3 h-3 text-white" />
                                          <span>{isActionLoading ? '...' : 'Disponibilizar agora'}</span>
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {/* Envio pelo WhatsApp */}
                          <div className="pt-2">
                            <a
                              href={getPatientDiaryWhatsAppUrl()}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="w-full py-2.5 bg-[#25D366] hover:bg-[#128C7E] text-white font-bold text-xs rounded-xl shadow-xs transition flex items-center justify-center space-x-2 cursor-pointer"
                            >
                              <MessageSquare className="w-4 h-4" />
                              <span>Enviar link dos questionários no WhatsApp do paciente</span>
                            </a>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                </div>

                {/* Rodapé da Trilha com Navegação em Passos + Salvamento Rápido de 1 Clique em Qualquer Etapa */}
                <div className="p-4 sm:p-5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
                  <div className="flex items-center gap-2">
                    {sessionStep > 1 ? (
                      <button
                        type="button"
                        onClick={() => setSessionStep((prev) => Math.max(1, prev - 1))}
                        className="px-4 py-2 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs rounded-xl border border-slate-300 transition inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                        <span>Voltar</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setShowSessionModal(false)}
                        className="px-4 py-2 bg-white hover:bg-slate-100 text-slate-600 font-bold text-xs rounded-xl border border-slate-300 transition cursor-pointer"
                      >
                        Cancelar
                      </button>
                    )}

                    {currentSessionParticipant?.sessions?.some(
                      (s) => s.sessionNumber === currentSessionForm.sessionNumber
                    ) && (
                      <button
                        type="button"
                        disabled={savingSession}
                        onClick={() =>
                          handleDeleteClinicalSession(
                            currentSessionForm.participantId,
                            currentSessionForm.sessionNumber
                          )
                        }
                        className="px-3 py-2 bg-red-50 hover:bg-red-100 text-red-700 font-bold text-xs rounded-xl border border-red-200 transition cursor-pointer disabled:opacity-50"
                        title="Excluir registro desta sessão caso tenha sido aberta ou salva por engano"
                      >
                        Excluir sessão
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {sessionStep < 4 && (
                      <button
                        type="submit"
                        disabled={savingSession}
                        className="px-4 py-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold text-xs rounded-xl transition disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                        title="Salvar imediatamente os dados já preenchidos sem precisar avançar todas as etapas"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span>{savingSession ? 'Salvando...' : 'Salvar agora'}</span>
                      </button>
                    )}
                    {sessionStep < 4 ? (
                      <button
                        type="button"
                        onClick={() => setSessionStep((prev) => Math.min(4, prev + 1))}
                        className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-xs transition inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <span>Avançar para Passo {sessionStep + 1}</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    ) : (
                      <button
                        type="submit"
                        disabled={savingSession}
                        className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-md transition disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>{savingSession ? 'Salvando...' : 'Concluir e salvar atendimento'}</span>
                      </button>
                    )}
                  </div>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* Modal de Questionários, Escalas Clínicas (EVA) & Exportação de Respostas */}
      {showResponsesModal && currentResponsesParticipant && (() => {
        const part = currentResponsesParticipant;
        const projectForms = project?.forms || [];
        const responses = part.responses || [];
        const sessions = part.sessions || [];
        const isCurrentBlinded = overrideBlindedView !== null ? overrideBlindedView : (project?.isBlinded ?? false);

        // 1. Incluir perguntas customizadas de anamnese do estudo na listagem de questionários
        const allModalForms = [...projectForms];
        let anamnesisQuestions: any[] = [];
        if (project?.anamnesisTemplate) {
          try {
            const tmpl = JSON.parse(project.anamnesisTemplate);
            if (Array.isArray(tmpl.questions) && tmpl.questions.length > 0) {
              anamnesisQuestions = tmpl.questions;
            }
          } catch {}
        }
        if (anamnesisQuestions.length > 0) {
          allModalForms.unshift({
            id: `anamnesis_${project.id}`,
            title: 'Ficha de Anamnese & Critérios de Participação',
            description: 'Questionário inicial com perguntas e critérios específicos deste estudo clínico.',
            questionsJson: JSON.stringify(anamnesisQuestions),
            expirationHours: 72,
            allowLate: true,
            createdAt: new Date(),
            projectId: project.id,
          } as any);
        }

        // Também inclui formulários referenciados nas respostas que possam não constar na lista principal
        responses.forEach((r) => {
          if (r.form && !allModalForms.some((f) => f.id === r.formId)) {
            allModalForms.push(r.form as any);
          }
        });

        // 2. Processar respostas de formulários do participante para exibição imediata
        const parsedFormResponses = responses.map((r) => {
          let answers: Record<string, any> = {};
          try {
            answers = JSON.parse(r.answersJson || '{}');
          } catch {}

          let questions: any[] = [];
          const matchingForm = allModalForms.find((f) => f.id === r.formId);
          try {
            if (matchingForm?.questionsJson) {
              questions = JSON.parse(matchingForm.questionsJson);
            } else if (r.form?.questionsJson) {
              questions = JSON.parse(r.form.questionsJson);
            }
          } catch {}

          const items: Array<{ title: string; type: string; value: any; displayValue: string }> = [];
          let extractedVas: number | null = null;
          let analgesicUsed: string | null = null;
          let painTypeVal: string | null = null;

          questions.forEach((q: any) => {
            const val = answers[q.id];
            if (val !== undefined && val !== null && val !== '') {
              let displayValue = String(val);
              const lowerTitle = (q.title || '').toLowerCase();
              if (q.type === 'vas' || lowerTitle.includes('sensib') || lowerTitle.includes('dor')) {
                const num = Number(val);
                if (!isNaN(num)) {
                  extractedVas = num;
                  displayValue = `${num.toFixed(1)} / 10.0`;
                }
              } else if (q.type === 'likert' || q.type === 'choice') {
                const opt = q.options?.find((o: any) => String(o.value) === String(val));
                displayValue = opt ? `${opt.label} (${val})` : String(val);
                if (lowerTitle.includes('sensação') || lowerTitle.includes('tipo')) {
                  painTypeVal = displayValue;
                }
              } else if (q.type === 'matrix') {
                displayValue = val === 'NA' ? 'NA (Não se aplica)' : `Nota ${val}`;
              } else if (q.type === 'boolean') {
                displayValue = val === 'Sim' || val === true || val === 'sim' ? 'Sim' : 'Não';
                if (lowerTitle.includes('analgés') || lowerTitle.includes('medic')) {
                  analgesicUsed = displayValue;
                }
              }
              items.push({
                title: q.title || q.label || 'Pergunta',
                type: q.type,
                value: val,
                displayValue,
              });
            }
          });

          return {
            responseId: r.id,
            formId: r.formId,
            formTitle: matchingForm?.title || r.form?.title || 'Questionário Clínico',
            submittedAt: r.submittedAt,
            extractedVas,
            analgesicUsed,
            painTypeVal,
            items,
            answers,
          };
        });

        // Gera a exportação tabular individual
        const exportData = generateParticipantTabularExport(part, allModalForms);

        // Obter meta de liberação da 1ª sessão (ou da sessão ativa) para formulários
        const firstSessionNotes = sessions[0]?.notes || null;
        const globalUnlockMeta = parseUnlockMeta(firstSessionNotes);

        return (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-50">
            <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 duration-150 overflow-hidden">
              {/* Cabeçalho */}
              <div className="p-5 sm:p-6 border-b border-slate-100 bg-slate-50/70">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center space-x-2.5">
                      <span className="px-2.5 py-1 bg-slate-900 text-white font-mono text-xs font-bold rounded-lg uppercase tracking-wide shadow-2xs">
                        {part.researchCode}
                      </span>
                      <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                        Respostas do paciente e painel bioestatístico
                      </h2>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-600 mt-1">
                      Paciente: <strong className="text-slate-800">{part.patient.fullName}</strong> • Grupo: <span className="font-semibold text-blue-700">{part.group || 'Pendente'}</span> • Contato: {part.patient.phoneWhatsApp || 'Sem telefone'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={refreshingResponses}
                      onClick={() => handleOpenResponses(part, responsesModalTab)}
                      className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-xl text-xs font-bold transition inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      title="Recarregar respostas em tempo real"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${refreshingResponses ? 'animate-spin' : ''}`} />
                      <span>{refreshingResponses ? 'Atualizando...' : 'Atualizar respostas'}</span>
                    </button>
                    <button
                      onClick={() => setShowResponsesModal(false)}
                      className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-200/60 transition cursor-pointer"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                {/* Simulador Interativo de Cegamento */}
                <div className="flex flex-wrap items-center gap-2 mt-3 pt-2.5 border-t border-slate-200/70">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    Simular papel:
                  </span>
                  <button
                    type="button"
                    onClick={() => setOverrideBlindedView(false)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer ${
                      !isCurrentBlinded
                        ? 'bg-blue-600 text-white shadow-xs ring-2 ring-blue-300'
                        : 'bg-white hover:bg-slate-100 text-slate-600 border border-slate-200'
                    }`}
                    title="Simular pesquisador não cego ou coordenador (visualiza todas as respostas)"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Pesquisador não cego (ver respostas)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setOverrideBlindedView(true)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer ${
                      isCurrentBlinded
                        ? 'bg-amber-600 text-white shadow-xs ring-2 ring-amber-300'
                        : 'bg-white hover:bg-slate-100 text-slate-600 border border-slate-200'
                    }`}
                    title="Simular avaliador cego (respostas mascaradas conforme protocolo)"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Avaliador cego (mascarado)</span>
                  </button>
                  {overrideBlindedView !== null && (
                    <button
                      type="button"
                      onClick={() => setOverrideBlindedView(null)}
                      className="text-[11px] text-slate-400 hover:text-slate-600 underline ml-1 cursor-pointer"
                      title="Restaurar regra original do usuário logado"
                    >
                      Resetar ({project?.isBlinded ? 'Cego' : 'Não cego'})
                    </button>
                  )}
                </div>

                {/* Abas de Navegação Interna */}
                <div className="flex border-b border-slate-200 mt-4 -mb-5 sm:-mb-6 overflow-x-auto">
                  <button
                    type="button"
                    onClick={() => setResponsesModalTab('scales')}
                    className={`px-4 py-2.5 text-xs font-bold border-b-2 transition flex items-center space-x-2 whitespace-nowrap cursor-pointer ${
                      responsesModalTab === 'scales'
                        ? 'border-indigo-600 text-indigo-700 bg-white'
                        : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <BarChart3 className="w-4 h-4" />
                    <span>Escalas clínicas e diários (EVA)</span>
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-indigo-100 text-indigo-800 font-bold">
                      {sessions.length} {sessions.length === 1 ? 'sessão' : 'sessões'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setResponsesModalTab('forms')}
                    className={`px-4 py-2.5 text-xs font-bold border-b-2 transition flex items-center space-x-2 whitespace-nowrap cursor-pointer ${
                      responsesModalTab === 'forms'
                        ? 'border-blue-600 text-blue-700 bg-white'
                        : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <ClipboardList className="w-4 h-4" />
                    <span>Questionários e eCRF</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                        responses.length > 0
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                          : 'bg-blue-100 text-blue-800'
                      }`}
                    >
                      {responses.length > 0
                        ? `${responses.length} respondido(s)`
                        : `${responses.length}/${projectForms.length}`}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setResponsesModalTab('export')}
                    className={`px-4 py-2.5 text-xs font-bold border-b-2 transition flex items-center space-x-2 whitespace-nowrap cursor-pointer ${
                      responsesModalTab === 'export'
                        ? 'border-emerald-600 text-emerald-700 bg-white'
                        : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <Download className="w-4 h-4" />
                    <span>Exportar respostas (estatística)</span>
                  </button>
                </div>
              </div>

              {/* Conteúdo com Scroll */}
              <div className="p-5 sm:p-6 overflow-y-auto space-y-6 flex-1 bg-slate-50/30">
                {/* ABA 1: ESCALAS CLÍNICAS & DIÁRIOS DE DOR (EVA) */}
                {responsesModalTab === 'scales' && (
                  <div className="space-y-6">
                    {/* Alerta de Destaque quando há questionários preenchidos */}
                    {parsedFormResponses.length > 0 && (
                      <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
                        <div className="flex items-start space-x-3">
                          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                          <div>
                            <h4 className="text-xs font-bold text-slate-900">
                              {parsedFormResponses.length} questionário(s) respondido(s) pelo paciente
                            </h4>
                            <p className="text-xs text-slate-600 mt-0.5">
                              As respostas completas das perguntas e escalas clínicas estão correlacionadas abaixo nas sessões e detalhadas na aba questionários e eCRF.
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setResponsesModalTab('forms')}
                          className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition shrink-0 cursor-pointer flex items-center justify-center space-x-1.5 shadow-2xs"
                        >
                          <ClipboardList className="w-3.5 h-3.5" />
                          <span>Ver na aba questionários</span>
                        </button>
                      </div>
                    )}
                    {sessions.length === 0 ? (
                      <div className="text-center py-12 bg-white rounded-2xl border border-dashed border-slate-300 p-8">
                        <Activity className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                        <h3 className="text-base font-bold text-slate-700">Nenhuma sessão clínica registrada ainda</h3>
                        <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                          Inicie o primeiro atendimento deste participante para registrar a Sessão 1 e liberar os diários de sensibilidade (0h, 1h, 24h, 48h).
                        </p>
                      </div>
                    ) : (
                      sessions.map((sess) => {
                        const unlockMeta = parseUnlockMeta(sess.notes);
                        const isManualMode = unlockMeta.releaseMode === 'MANUAL';
                        const moments: Array<'0h' | '1h' | '24h' | '48h'> = ['0h', '1h', '24h', '48h'];

                        return (
                          <div
                            key={sess.id}
                            className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden"
                          >
                            {/* Barra da Sessão */}
                            <div className="p-4 bg-slate-50 border-b border-slate-200/80 flex flex-col md:flex-row md:items-center justify-between gap-3">
                              <div>
                                <div className="flex items-center space-x-2">
                                  <span className="px-2.5 py-0.5 bg-indigo-600 text-white rounded text-xs font-mono font-bold">
                                    Sessão {sess.sessionNumber}
                                  </span>
                                  <h3 className="font-bold text-slate-800 text-sm">
                                    {sess.sessionType || `Atendimento Clínico ${sess.sessionNumber}`}
                                  </h3>
                                </div>
                                <p className="text-xs text-slate-500 mt-0.5">
                                  Realizada em: <strong className="text-slate-700">{new Date(sess.sessionDate).toLocaleDateString('pt-BR')}</strong>
                                  {sess.operatorName && ` • Operador: ${sess.operatorName}`}
                                </p>
                              </div>

                              {/* Controles de Liberação da Sessão */}
                              <div className="flex flex-wrap items-center gap-2">
                                {/* Modo de Liberação */}
                                <div className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border bg-white border-slate-200 text-slate-700">
                                  {isManualMode ? (
                                    <>
                                      <Lock className="w-3.5 h-3.5 text-amber-600" />
                                      <span>Modo manual</span>
                                    </>
                                  ) : (
                                    <>
                                      <Clock className="w-3.5 h-3.5 text-emerald-600" />
                                      <span>Liberação automática (GCP)</span>
                                    </>
                                  )}
                                </div>

                                <button
                                  type="button"
                                  disabled={unlockingAction === `${sess.sessionNumber}-SET_MODE`}
                                  onClick={() =>
                                    handleToggleUnlock(
                                      part.id,
                                      sess.sessionNumber,
                                      'SET_MODE',
                                      undefined,
                                      isManualMode ? 'AUTO' : 'MANUAL'
                                    )
                                  }
                                  className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold border border-slate-200 transition cursor-pointer"
                                  title="Alternar entre liberação automática por tempo e liberação manual"
                                >
                                  {isManualMode ? 'Mudar p/ Automático' : 'Mudar p/ Manual'}
                                </button>

                                <button
                                  type="button"
                                  disabled={unlockingAction === `${sess.sessionNumber}-UNLOCK_ALL`}
                                  onClick={() =>
                                    handleToggleUnlock(part.id, sess.sessionNumber, 'UNLOCK_ALL')
                                  }
                                  className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg text-xs font-bold border border-indigo-200 transition cursor-pointer flex items-center space-x-1"
                                  title="Liberar imediatamente todos os 4 momentos de dor para o paciente responder agora"
                                >
                                  <Unlock className="w-3.5 h-3.5 text-indigo-600" />
                                  <span>Liberar todos</span>
                                </button>
                              </div>
                            </div>

                            {/* Grid dos 4 Momentos de Avaliação */}
                            <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                              {moments.map((m) => {
                                const details = extractDiaryMomentDetails(sess, m);
                                const hasDirectScore = details.score !== null && details.score !== undefined;
                                const isZeroWithoutDiary = details.score === 0 && !details.painType && !details.usedAnalgesic && !details.gingivalSensation && !details.otherSymptoms;

                                // Correlacionar com resposta de questionário que contenha escala EVA:
                                const matchingFormResp = m === '0h'
                                  ? parsedFormResponses.find((pr) => pr.extractedVas !== null)
                                  : null;

                                const scoreToShow = (matchingFormResp?.extractedVas !== null && matchingFormResp?.extractedVas !== undefined && (isZeroWithoutDiary || !hasDirectScore))
                                  ? matchingFormResp.extractedVas
                                  : details.score;

                                const hasScore = scoreToShow !== null && scoreToShow !== undefined;
                                const isUnlocked = unlockMeta.unlockedMoments.includes(m);
                                const isActionLoading = unlockingAction === `${sess.sessionNumber}-${m}`;

                                const painTypeToShow = details.painType || matchingFormResp?.painTypeVal;
                                const usedAnalgesicToShow = details.usedAnalgesic || matchingFormResp?.analgesicUsed;
                                const submittedAtToShow = details.submittedAt || (matchingFormResp?.submittedAt ? new Date(matchingFormResp.submittedAt).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : undefined);

                                const momentLabels: Record<string, { title: string; subtitle: string }> = {
                                  '0h': { title: 'Imediato (0h)', subtitle: 'Durante a sessão clínica' },
                                  '1h': { title: '1 Hora Pós', subtitle: '45min a 1h pós-atendimento' },
                                  '24h': { title: '24 Horas Pós', subtitle: 'No dia seguinte' },
                                  '48h': { title: '48 Horas Pós', subtitle: 'Dois dias pós-atendimento' },
                                };

                                return (
                                  <div
                                    key={m}
                                    className={`rounded-xl border p-3.5 flex flex-col justify-between transition ${
                                      hasScore
                                        ? 'bg-slate-50/70 border-slate-200'
                                        : isUnlocked
                                        ? 'bg-emerald-50/50 border-emerald-200'
                                        : 'bg-white border-slate-200'
                                    }`}
                                  >
                                    <div>
                                      <div className="flex items-center justify-between">
                                        <span className="text-xs font-bold text-slate-800">
                                          {momentLabels[m].title}
                                        </span>
                                        {hasScore ? (
                                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                                            Respondido
                                          </span>
                                        ) : isUnlocked ? (
                                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                                            Liberado
                                          </span>
                                        ) : isManualMode ? (
                                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                                            Aguardando Manual
                                          </span>
                                        ) : (
                                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                                            Por Tempo (GCP)
                                          </span>
                                        )}
                                      </div>
                                      <p className="text-[10px] text-slate-400 mt-0.5">
                                        {momentLabels[m].subtitle}
                                      </p>

                                      {/* Escore e Detalhes da Dor */}
                                      <div className="mt-3">
                                        {hasScore ? (
                                          isCurrentBlinded ? (
                                            <div className="bg-amber-50 border border-amber-200 rounded-lg p-2.5 text-center">
                                              <Lock className="w-4 h-4 text-amber-700 mx-auto mb-1" />
                                              <span className="text-[11px] font-bold text-amber-900 block">
                                                EVA Mascarada
                                              </span>
                                              <span className="text-[10px] text-amber-700">Avaliador Cego</span>
                                            </div>
                                          ) : (
                                            <div className="space-y-1.5">
                                              <div className="flex items-baseline justify-between">
                                                <span className="text-xs text-slate-500 font-medium">EVA:</span>
                                                <span className="text-lg font-black font-mono text-indigo-700">
                                                  {Number(scoreToShow).toFixed(1)}
                                                  <span className="text-xs text-slate-400 font-normal"> / 10.0</span>
                                                </span>
                                              </div>

                                              {/* Barra de Intensidade */}
                                              <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                                                <div
                                                  className={`h-full rounded-full transition-all ${
                                                    (scoreToShow || 0) <= 2
                                                      ? 'bg-emerald-500'
                                                      : (scoreToShow || 0) <= 5
                                                      ? 'bg-amber-500'
                                                      : 'bg-red-500'
                                                  }`}
                                                  style={{ width: `${Math.min(Math.max(((scoreToShow || 0) / 10) * 100, 0), 100)}%` }}
                                                />
                                              </div>

                                              {/* Detalhes Clínicos do Relato */}
                                              <div className="pt-2 border-t border-slate-200/60 text-[11px] text-slate-600 space-y-0.5">
                                                {painTypeToShow && (
                                                  <p>
                                                    <strong className="text-slate-700">Tipo:</strong> {painTypeToShow}
                                                  </p>
                                                )}
                                                {usedAnalgesicToShow && (
                                                  <p>
                                                    <strong className="text-slate-700">Analgésico:</strong>{' '}
                                                    <span
                                                      className={
                                                        usedAnalgesicToShow === 'Sim'
                                                          ? 'text-red-600 font-bold'
                                                          : 'text-slate-600'
                                                      }
                                                    >
                                                      {usedAnalgesicToShow}
                                                    </span>{' '}
                                                    {details.analgesicDetails ? `(${details.analgesicDetails})` : ''}
                                                  </p>
                                                )}
                                                {details.gingivalSensation && (
                                                  <p>
                                                    <strong className="text-slate-700">Gengiva:</strong> {details.gingivalSensation}
                                                  </p>
                                                )}
                                                {details.otherSymptoms && (
                                                  <p>
                                                    <strong className="text-slate-700">Obs:</strong> {details.otherSymptoms}
                                                  </p>
                                                )}
                                                {submittedAtToShow && (
                                                  <p className="text-[10px] text-slate-400 pt-1">
                                                    Envio: {submittedAtToShow}
                                                  </p>
                                                )}

                                                {/* Perguntas e respostas do questionário vinculado */}
                                                {matchingFormResp && matchingFormResp.items.length > 0 && (
                                                  <div className="pt-2 mt-2 border-t border-slate-200/70 space-y-1.5">
                                                    <span className="text-[10px] font-bold text-slate-700 uppercase tracking-wide block">
                                                      Respostas ({matchingFormResp.formTitle}):
                                                    </span>
                                                    <div className="space-y-1">
                                                      {matchingFormResp.items.map((item, itemIdx) => (
                                                        <div
                                                          key={itemIdx}
                                                          className="p-1.5 rounded-md bg-white border border-slate-200/80 text-[11px] flex justify-between items-center gap-2 shadow-2xs"
                                                        >
                                                          <span className="text-slate-600 font-medium truncate" title={item.title}>
                                                            {item.title}
                                                          </span>
                                                          <span className="font-bold text-indigo-900 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-100 text-[10px] shrink-0 font-mono">
                                                            {item.displayValue}
                                                          </span>
                                                        </div>
                                                      ))}
                                                    </div>
                                                  </div>
                                                )}
                                              </div>
                                            </div>
                                          )
                                        ) : (
                                          <div className="text-center py-3 text-slate-400 text-xs">
                                            <span>Ainda não respondido pelo paciente.</span>
                                          </div>
                                        )}
                                      </div>
                                    </div>

                                    {/* Botões de Ação para o Momento (Se ainda pendente) */}
                                    {!hasScore && (
                                      <div className="mt-3 pt-2 border-t border-slate-100 flex flex-col gap-1.5">
                                        {isUnlocked ? (
                                          <button
                                            type="button"
                                            disabled={isActionLoading}
                                            onClick={() =>
                                              handleToggleUnlock(
                                                part.id,
                                                sess.sessionNumber,
                                                'LOCK_MOMENT',
                                                m
                                              )
                                            }
                                            className="w-full py-1.5 px-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-bold transition flex items-center justify-center space-x-1 cursor-pointer"
                                            title="Bloquear novamente este momento no portal do paciente"
                                          >
                                            <Lock className="w-3 h-3 text-slate-500" />
                                            <span>{isActionLoading ? 'Processando...' : 'Bloquear acesso'}</span>
                                          </button>
                                        ) : (
                                          <button
                                            type="button"
                                            disabled={isActionLoading}
                                            onClick={() =>
                                              handleToggleUnlock(
                                                part.id,
                                                sess.sessionNumber,
                                                'UNLOCK_MOMENT',
                                                m
                                              )
                                            }
                                            className="w-full py-1.5 px-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold shadow-2xs transition flex items-center justify-center space-x-1 cursor-pointer"
                                            title="Liberar imediatamente este momento no celular do paciente agora"
                                          >
                                            <Unlock className="w-3 h-3 text-white" />
                                            <span>{isActionLoading ? 'Liberando...' : 'Liberar agora'}</span>
                                          </button>
                                        )}

                                        {part.patient.phoneWhatsApp && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              const cleanPhone = part.patient.phoneWhatsApp.replace(/\D/g, '');
                                              const fullPhone = cleanPhone.startsWith('55') ? cleanPhone : `55${cleanPhone}`;
                                              const origin = typeof window !== 'undefined' ? window.location.origin : '';
                                              const link = `${origin}/paciente?code=${part.researchCode}&tab=diary`;
                                              const text = encodeURIComponent(
                                                `Olá ${part.patient.fullName}! Seu diário de sensibilidade (${momentLabels[m].title}) da Sessão ${sess.sessionNumber} está disponível para preenchimento. Acesse pelo link: ${link}`
                                              );
                                              window.open(`https://wa.me/${fullPhone}?text=${text}`, '_blank');
                                            }}
                                            className="w-full py-1 px-2 bg-[#25D366]/10 hover:bg-[#25D366]/20 text-[#128C7E] rounded-lg text-[10px] font-bold transition flex items-center justify-center space-x-1 cursor-pointer"
                                          >
                                            <MessageSquare className="w-3.5 h-3.5" />
                                            <span>Lembrar no WhatsApp</span>
                                          </button>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>

                            {/* Questionários & Respostas do Paciente vinculados a este período/sessão */}
                            {parsedFormResponses.length > 0 && (
                              <div className="p-4 border-t border-slate-200/80 bg-slate-50/60">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                                  <div className="flex items-center space-x-2">
                                    <ClipboardList className="w-4 h-4 text-blue-600" />
                                    <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wide">
                                      Respostas Completas dos Questionários do Paciente ({parsedFormResponses.length})
                                    </h4>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => setResponsesModalTab('forms')}
                                    className="text-xs font-bold text-blue-600 hover:text-blue-800 hover:underline inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <span>Ver detalhes na aba Questionários</span>
                                    <span>→</span>
                                  </button>
                                </div>

                                <div className="space-y-3">
                                  {parsedFormResponses.map((pfr) => (
                                    <div
                                      key={pfr.responseId}
                                      className="bg-white rounded-xl border border-blue-200 p-4 shadow-xs"
                                    >
                                      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2.5 mb-3 border-b border-slate-100 gap-1.5">
                                        <div className="flex items-center space-x-2">
                                          <span className="w-2 h-2 rounded-full bg-emerald-500" />
                                          <h5 className="font-bold text-slate-900 text-xs sm:text-sm">
                                            {pfr.formTitle}
                                          </h5>
                                        </div>
                                        <div className="flex items-center space-x-2">
                                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                                            Respondido
                                          </span>
                                          <span className="text-[11px] text-slate-400">
                                            {new Date(pfr.submittedAt).toLocaleDateString('pt-BR', {
                                              day: '2-digit',
                                              month: '2-digit',
                                              year: 'numeric',
                                              hour: '2-digit',
                                              minute: '2-digit',
                                            })}
                                          </span>
                                        </div>
                                      </div>

                                      {/* Lista de Questões e Respostas */}
                                      <div className="space-y-2">
                                        {pfr.items.map((it, idx) => (
                                          <div
                                            key={idx}
                                            className="p-2.5 bg-slate-50/80 rounded-lg border border-slate-200/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                                          >
                                            <div className="min-w-0">
                                              <span className="text-[10px] uppercase font-bold text-slate-400 block">
                                                Item {idx + 1}
                                              </span>
                                              <span className="text-xs font-medium text-slate-800 block">
                                                {it.title}
                                              </span>
                                            </div>
                                            <div className="shrink-0 text-left sm:text-right">
                                              <span className="inline-block px-2.5 py-1 rounded-md text-xs font-bold font-mono bg-blue-50 text-blue-900 border border-blue-200 shadow-2xs">
                                                {it.displayValue}
                                              </span>
                                            </div>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                )}

                {/* ABA 2: QUESTIONÁRIOS DE PESQUISA & eCRF */}
                {responsesModalTab === 'forms' && (
                  <div className="space-y-4">
                    {allModalForms.length === 0 ? (
                      <div className="text-center py-10 text-slate-400 bg-white rounded-2xl border border-slate-200">
                        <ClipboardList className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                        <p className="text-sm font-medium">Nenhum questionário cadastrado para este projeto.</p>
                        <Link
                          href={`/construtor?projectId=${project.id}`}
                          className="inline-block mt-3 text-xs font-bold text-blue-600 hover:underline"
                        >
                          + Criar questionários no Construtor de Fichas
                        </Link>
                      </div>
                    ) : (
                      allModalForms.map((form) => {
                        const rawResp = responses.find((r) => r.formId === form.id);
                        let anAnswers: Record<string, any> = {};
                        if (part.anamnesisData) {
                          try {
                            const d = JSON.parse(part.anamnesisData);
                            anAnswers = d.answers || (typeof d === 'object' ? d : {});
                          } catch {}
                        }
                        const resp = rawResp || (form.id === `anamnesis_${project.id}` && Object.keys(anAnswers).length > 0 ? {
                          id: `anamnesis_resp_${part.id}`,
                          formId: form.id,
                          submittedAt: new Date().toISOString(),
                          answersJson: JSON.stringify(anAnswers),
                        } : null);

                        const isUnlocked = globalUnlockMeta.unlockedForms.includes(form.id);
                        const isActionLoading = unlockingAction === `form-${form.id}`;

                        let parsedQuestions: any[] = [];
                        try {
                          if (form.questionsJson) {
                            parsedQuestions = JSON.parse(form.questionsJson);
                          } else if ((resp as any)?.form?.questionsJson) {
                            parsedQuestions = JSON.parse((resp as any).form.questionsJson);
                          }
                        } catch (e) {
                          parsedQuestions = [];
                        }

                        let answers: Record<string, any> = {};
                        if (resp) {
                          try {
                            answers = JSON.parse(resp.answersJson || '{}');
                          } catch (e) {
                            answers = {};
                          }
                        }

                        return (
                          <div
                            key={form.id}
                            className={`rounded-xl border transition p-5 ${
                              resp
                                ? 'border-blue-200 bg-white shadow-xs'
                                : 'border-slate-200 bg-slate-50/50'
                            }`}
                          >
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 mb-4">
                              <div>
                                <div className="flex items-center gap-2 mb-1">
                                  <span
                                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                      (form.description || '').toLowerCase().includes('tempo') || (form.description || '').toLowerCase().includes('domiciliar')
                                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                                        : 'bg-blue-50 text-blue-800 border-blue-200'
                                    }`}
                                  >
                                    {(form.description || '').toLowerCase().includes('tempo') || (form.description || '').toLowerCase().includes('domiciliar')
                                      ? '⏱️ Acompanhamento Domiciliar por Tempo'
                                      : '🩺 Vinculado à Consulta Clínica'}
                                  </span>
                                </div>
                                <h3 className="font-bold text-slate-800 text-base flex items-center space-x-2">
                                  <span>{form.title}</span>
                                </h3>
                                {form.description && (
                                  <p className="text-xs text-slate-500 mt-0.5">{form.description}</p>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                {resp ? (
                                  <span className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                                    <span>
                                      Respondido em{' '}
                                      {new Date(resp.submittedAt).toLocaleDateString('pt-BR', {
                                        day: '2-digit',
                                        month: '2-digit',
                                        year: 'numeric',
                                        hour: '2-digit',
                                        minute: '2-digit',
                                      })}
                                    </span>
                                  </span>
                                ) : (
                                  <>
                                    <span className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-300">
                                      <Clock className="w-3.5 h-3.5 text-amber-700" />
                                      <span>Pendente</span>
                                    </span>

                                    {/* Controle de Liberação do Questionário */}
                                    {isUnlocked ? (
                                      <button
                                        type="button"
                                        disabled={isActionLoading}
                                        onClick={() => handleToggleUnlockForm(part.id, form.id, 'LOCK_FORM')}
                                        className="px-2.5 py-1 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg text-xs font-bold transition flex items-center space-x-1 cursor-pointer"
                                        title="Bloquear questionário no portal do paciente"
                                      >
                                        <Lock className="w-3 h-3 text-slate-500" />
                                        <span>{isActionLoading ? '...' : 'Bloquear'}</span>
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        disabled={isActionLoading}
                                        onClick={() => handleToggleUnlockForm(part.id, form.id, 'UNLOCK_FORM')}
                                        className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow-2xs transition flex items-center space-x-1 cursor-pointer"
                                        title="Liberar este questionário para resposta imediata no portal do paciente"
                                      >
                                        <Unlock className="w-3 h-3 text-white" />
                                        <span>{isActionLoading ? '...' : 'Liberar questionário agora'}</span>
                                      </button>
                                    )}

                                    <button
                                      type="button"
                                      onClick={() =>
                                        openWhatsAppReminder(
                                          part.patient.phoneWhatsApp,
                                          part.researchCode,
                                          form.title,
                                          part.patient.fullName
                                        )
                                      }
                                      className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-lg text-xs font-bold bg-[#25D366] hover:bg-[#128C7E] text-white shadow-xs transition cursor-pointer"
                                      title="Enviar cobrança ou lembrete via WhatsApp"
                                    >
                                      <MessageSquare className="w-3.5 h-3.5" />
                                      <span>Lembrar no WhatsApp</span>
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>

                            {/* Perguntas e Respostas */}
                            {resp ? (
                              isCurrentBlinded ? (
                                <div className="bg-amber-50/80 border border-amber-200 rounded-xl p-4 text-left">
                                  <div className="flex items-start space-x-3">
                                    <Lock className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                                    <div>
                                      <h4 className="text-sm font-bold text-amber-900">
                                        Conteúdo Mascarado — Avaliador Cego
                                      </h4>
                                      <p className="text-xs text-amber-800 mt-1 leading-relaxed">
                                        Conforme as normas de ensaio clínico duplo-cego (GCP / ICH E6), avaliadores cegos não têm acesso aos escores ou respostas relatadas pelo paciente para evitar quebra de imparcialidade na avaliação clínica.
                                      </p>
                                      <div className="mt-3 flex flex-wrap items-center gap-2">
                                        <span className="text-[11px] font-semibold text-emerald-800 bg-emerald-100/80 px-2.5 py-1 rounded-md border border-emerald-300 inline-flex items-center gap-1">
                                          <CheckCircle2 className="w-3 h-3 text-emerald-700" /> Status confirmado: Respondido ({new Date(resp.submittedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })})
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => setOverrideBlindedView(false)}
                                          className="text-xs font-bold text-blue-700 hover:text-blue-900 underline inline-flex items-center gap-1 cursor-pointer"
                                        >
                                          <Eye className="w-3.5 h-3.5" />
                                          <span>Alternar para visão não cega e ver respostas</span>
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              ) : (
                                <div className="space-y-4">
                                  <div className="flex items-center justify-between bg-blue-50/60 border border-blue-200 rounded-lg px-3 py-1.5 text-xs text-blue-800">
                                    <span className="font-semibold flex items-center space-x-1.5">
                                      <Eye className="w-3.5 h-3.5 text-blue-700" />
                                      <span>Acesso não cego / coordenação: visualização integral das respostas</span>
                                    </span>
                                    <span className="font-mono text-[11px] text-blue-600">ID: {resp.id.slice(0, 8)}</span>
                                  </div>

                                  {parsedQuestions.length === 0 ? (
                                    <div className="bg-slate-50 p-3 rounded-lg text-xs font-mono text-slate-600">
                                      <pre>{JSON.stringify(answers, null, 2)}</pre>
                                    </div>
                                  ) : (
                                    parsedQuestions.map((q: any, idx: number) => {
                                      const val = answers[q.id];
                                      const hasAnswer = val !== undefined && val !== null && val !== '';

                                      return (
                                        <div
                                          key={q.id || idx}
                                          className="p-3.5 bg-slate-50 rounded-xl border border-slate-100 space-y-1.5"
                                        >
                                          <div className="flex justify-between items-start gap-4">
                                            <div>
                                              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">
                                                Questão {idx + 1}
                                              </span>
                                              <p className="text-sm font-medium text-slate-800">
                                                {q.label || q.title || `Item ${idx + 1}`}
                                              </p>
                                              {q.observation && (
                                                <p className="text-xs text-slate-500 italic mt-0.5">
                                                  Obs: {q.observation}
                                                </p>
                                              )}
                                            </div>

                                            <div className="shrink-0 text-right">
                                              {q.type === 'instruction' ? (
                                                <span className="px-2.5 py-1 bg-slate-100 text-slate-500 rounded text-xs font-medium">
                                                  Texto informativo
                                                </span>
                                              ) : q.type === 'vas' ? (
                                                <div className="inline-flex flex-col items-end">
                                                  <span className="px-2.5 py-1 bg-indigo-50 border border-indigo-200 text-indigo-800 rounded-lg text-sm font-bold font-mono">
                                                    {hasAnswer ? `${Number(val).toFixed(1)} / 10.0` : '—'}
                                                  </span>
                                                  <span className="text-[10px] text-slate-400 mt-0.5">
                                                    Escala Visual Analógica (EVA)
                                                  </span>
                                                </div>
                                              ) : q.type === 'matrix' ? (
                                                <span className="px-3 py-1 bg-purple-100 text-purple-800 rounded-lg text-xs font-bold border border-purple-200">
                                                  {hasAnswer ? (val === 'NA' ? 'NA (Não se aplica)' : `Nota ${val}`) : 'Não respondido'}
                                                </span>
                                              ) : q.type === 'boolean' ? (
                                                <span
                                                  className={`px-3 py-1 rounded-full text-xs font-bold ${
                                                    val === 'Sim' || val === true
                                                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                                      : 'bg-slate-200 text-slate-700'
                                                  }`}
                                                >
                                                  {hasAnswer ? String(val) : 'Não respondido'}
                                                </span>
                                              ) : q.type === 'choice' || q.type === 'likert' ? (
                                                <span className="px-3 py-1 bg-blue-100 text-blue-800 rounded-lg text-xs font-bold border border-blue-200">
                                                  {hasAnswer ? String(val) : 'Não respondido'}
                                                </span>
                                              ) : (
                                                <span className="text-sm font-semibold text-slate-800">
                                                  {hasAnswer ? String(val) : '—'}
                                                </span>
                                              )}
                                            </div>
                                          </div>

                                          {/* Barra de visualização para EVA */}
                                          {q.type === 'vas' && hasAnswer && (
                                            <div className="pt-2">
                                              <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden relative">
                                                <div
                                                  className="h-full bg-indigo-600 rounded-full transition-all"
                                                  style={{ width: `${Math.min(Math.max((Number(val) / 10) * 100, 0), 100)}%` }}
                                                />
                                              </div>
                                              <div className="flex justify-between text-[10px] text-slate-400 mt-1 font-medium">
                                                <span>{q.leftAnchor || '0.0 (Mínimo)'}</span>
                                                <span>{q.rightAnchor || '10.0 (Máximo)'}</span>
                                              </div>
                                            </div>
                                          )}
                                        </div>
                                      );
                                    })
                                  )}
                                </div>
                              )
                            ) : (
                              <div className="text-xs text-slate-400 italic py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                <span>Envie o link seguro via WhatsApp para o participante responder diretamente pelo celular.</span>
                                <a
                                  href={`/paciente?code=${part.researchCode}&tab=forms&formId=${form.id}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center space-x-1.5 text-emerald-600 hover:text-emerald-800 font-bold underline"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                  <span>Testar resposta no portal</span>
                                </a>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                )}

                {/* ABA 3: EXPORTAR RESPOSTAS DO PACIENTE (BIOESTATÍSTICA) */}
                {responsesModalTab === 'export' && (
                  <div className="space-y-5">
                    {/* Banner Informativo */}
                    <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div>
                        <h3 className="text-sm font-bold text-emerald-900 flex items-center space-x-1.5">
                          <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                          <span>Base de respostas estruturada para bioestatística</span>
                        </h3>
                        <p className="text-xs text-emerald-800 mt-0.5">
                          Dados desidentificados de todas as sessões e questionários deste voluntário. Copie para colar diretamente no <strong>Excel, SPSS, GraphPad Prism, Jamovi ou R</strong>.
                        </p>
                      </div>

                      {/* Botões de Ação de 1 Clique */}
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (typeof navigator !== 'undefined' && navigator.clipboard) {
                              navigator.clipboard.writeText(exportData.tsv);
                              setCopiedTSV(true);
                              setTimeout(() => setCopiedTSV(false), 3000);
                            }
                          }}
                          className={`px-3 py-2 rounded-xl text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer shadow-xs ${
                            copiedTSV
                              ? 'bg-emerald-600 text-white'
                              : 'bg-white hover:bg-slate-100 text-slate-800 border border-slate-300'
                          }`}
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>{copiedTSV ? 'Copiado para a área de transferência!' : 'Copiar TSV / Excel'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            const blob = new Blob([exportData.tsv], { type: 'text/tab-separated-values;charset=utf-8;' });
                            const url = URL.createObjectURL(blob);
                            const link = document.createElement('a');
                            link.setAttribute('href', url);
                            link.setAttribute('download', `respostas_${part.researchCode}.tsv`);
                            document.body.appendChild(link);
                            link.click();
                            document.body.removeChild(link);
                            URL.revokeObjectURL(url);
                          }}
                          className="px-3 py-2 bg-slate-900 hover:bg-black text-white rounded-xl text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer shadow-xs"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Baixar TSV</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            const blob = new Blob([exportData.json], { type: 'application/json;charset=utf-8;' });
                            const url = URL.createObjectURL(blob);
                            const link = document.createElement('a');
                            link.setAttribute('href', url);
                            link.setAttribute('download', `respostas_${part.researchCode}.json`);
                            document.body.appendChild(link);
                            link.click();
                            document.body.removeChild(link);
                            URL.revokeObjectURL(url);
                          }}
                          className="px-3 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5 text-slate-500" />
                          <span>Baixar JSON</span>
                        </button>
                      </div>
                    </div>

                    {/* Tabela de Pré-visualização dos Dados Tabulados */}
                    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                      <div className="p-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-700 uppercase tracking-wide">
                          Pré-visualização tabular (matriz longitudinal por sessão)
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {exportData.summaryRows.length} {exportData.summaryRows.length === 1 ? 'linha gerada' : 'linhas geradas'}
                        </span>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-xs text-left">
                          <thead className="bg-slate-100/70 text-slate-600 font-bold border-b border-slate-200">
                            <tr>
                              <th className="py-2 px-3">ID</th>
                              <th className="py-2 px-3">Grupo</th>
                              <th className="py-2 px-3">Sessão</th>
                              <th className="py-2 px-3">Data</th>
                              <th className="py-2 px-3">EVA 0h</th>
                              <th className="py-2 px-3">EVA 1h</th>
                              <th className="py-2 px-3">EVA 24h</th>
                              <th className="py-2 px-3">EVA 48h</th>
                              <th className="py-2 px-3">Analgésico</th>
                              <th className="py-2 px-3">Tipo de Dor</th>
                              <th className="py-2 px-3">Gengiva</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 font-mono">
                            {exportData.summaryRows.map((row, idx) => (
                              <tr key={idx} className="hover:bg-slate-50">
                                <td className="py-2 px-3 font-bold text-slate-800">{String(row.ID)}</td>
                                <td className="py-2 px-3">{String(row.GRUPO)}</td>
                                <td className="py-2 px-3">{String(row.SESSAO)}</td>
                                <td className="py-2 px-3">{String(row.DATA)}</td>
                                <td className="py-2 px-3 font-bold text-indigo-700">{String(row.EVA_0H)}</td>
                                <td className="py-2 px-3 font-bold text-indigo-700">{String(row.EVA_1H)}</td>
                                <td className="py-2 px-3 font-bold text-indigo-700">{String(row.EVA_24H)}</td>
                                <td className="py-2 px-3 font-bold text-indigo-700">{String(row.EVA_48H)}</td>
                                <td className="py-2 px-3">
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                      row.ANALGESICO === 'Sim'
                                        ? 'bg-red-100 text-red-800'
                                        : 'bg-slate-100 text-slate-600'
                                    }`}
                                  >
                                    {String(row.ANALGESICO)}
                                  </span>
                                </td>
                                <td className="py-2 px-3 text-slate-600">{String(row.TIPO_DOR || '—')}</td>
                                <td className="py-2 px-3 text-slate-600">{String(row.GENGIVA || 'Normal')}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* Resumo dos Questionários Preenchidos */}
                    <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
                      <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wide mb-3">
                        Questionários preenchidos pelo voluntário ({responses.length} de {projectForms.length})
                      </h4>
                      {responses.length === 0 ? (
                        <p className="text-xs text-slate-400 italic">Nenhum questionário preenchido ainda.</p>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {responses.map((resp) => {
                            const form = projectForms.find((f) => f.id === resp.formId);
                            let parsedCount = 0;
                            try {
                              const ans = JSON.parse(resp.answersJson || '{}');
                              parsedCount = Object.keys(ans).length;
                            } catch {}

                            return (
                              <div
                                key={resp.id}
                                className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between"
                              >
                                <div>
                                  <span className="text-xs font-bold text-slate-800 block">
                                    {form?.title || 'Formulário'}
                                  </span>
                                  <span className="text-[10px] text-slate-400">
                                    Enviado em {new Date(resp.submittedAt).toLocaleDateString('pt-BR')} às{' '}
                                    {new Date(resp.submittedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                                  </span>
                                </div>
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800">
                                  {parsedCount} itens
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Rodapé */}
              <div className="p-4 border-t border-slate-100 flex items-center justify-between bg-slate-50/70">
                <div className="text-xs text-slate-500">
                  Sessões: <strong className="text-slate-700">{sessions.length}</strong> | Formulários respondidos: <strong className="text-emerald-600">{responses.length}</strong> de <strong className="text-slate-700">{projectForms.length}</strong>
                </div>
                <button
                  type="button"
                  onClick={() => setShowResponsesModal(false)}
                  className="px-5 py-2 bg-slate-900 hover:bg-black text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer"
                >
                  Fechar
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Modal de Prontuário Clínico Completo / Dossiê do Paciente */}
      {showDossierModal && currentDossierParticipant && (
        <PatientDossierModal
          isOpen={showDossierModal}
          onClose={() => setShowDossierModal(false)}
          participant={currentDossierParticipant}
          project={project}
          studyProtocol={studyProtocol}
          onEditAnamnesis={(part) => {
            setShowDossierModal(false);
            openAnamnesisModal(part);
          }}
          onEditPatient={(part) => {
            setShowDossierModal(false);
            handleOpenEditPatient(part);
          }}
          onOpenSession={(part, sessionNum) => {
            setShowDossierModal(false);
            openSessionEditor(part, sessionNum);
          }}
          onParticipantUpdated={(partId, updatedAnamnesisData) => {
            setProject((prev) => {
              if (!prev) return prev;
              return {
                ...prev,
                participants: (prev.participants || []).map((p) =>
                  p.id === partId ? { ...p, anamnesisData: updatedAnamnesisData } : p
                ),
              };
            });
          }}
          isBlindedUser={isBlindedUser}
        />
      )}

    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-400">Carregando...</div>}>
      <DashboardContent />
    </Suspense>
  );
}
