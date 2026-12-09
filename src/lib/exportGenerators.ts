/**
 * Geradores de Scripts Estatísticos, Codebook e Formatos Científicos
 * UEPG - Departamento de Odontologia / Pós-Graduação em Clínica Integrada
 * Suporte para: R, SPSS, Jamovi, GraphPad Prism e Dicionário de Variáveis
 */

import { parseColorAssessmentData } from './unlockProtocol';

export interface ExportDatasetParticipant {
  researchCode: string;
  fullName?: string | null;
  biologicalSex: string;
  dateOfBirth?: string | null;
  status: string;
  group?: string | null;
  sessions?: Array<{
    sessionNumber: number;
    sessionDate?: string | null;
    shadeRight?: string | null;
    shadeLeft?: string | null;
    painScore0h?: number | null;
    painScore1h?: number | null;
    painScore24h?: number | null;
    painScore48h?: number | null;
    gingivalIrritation?: string | null;
    adverseEvents?: string | null;
    notes?: string | null;
  }>;
  responses?: Array<{
    id?: string;
    formId: string;
    answersJson: string;
    submittedAt?: string;
  }>;
}

export interface ExportTemplateForm {
  id: string;
  title: string;
  questionsJson?: string | null;
}

export interface UepgTemplateCSVOptions {
  includeParticipantName?: boolean;
  forms?: ExportTemplateForm[];
}

const VITA_CLASSICAL_SHADES = [
  'B1', 'A1', 'B2', 'D2', 'A2', 'C1', 'C2', 'D4',
  'A3', 'D3', 'B3', 'A3.5', 'B4', 'C3', 'A4', 'C4'
];

export const getVitaSGU = (shade: string | null | undefined): number => {
  if (!shade) return 0;
  const idx = VITA_CLASSICAL_SHADES.indexOf(shade.toUpperCase().trim());
  return idx >= 0 ? idx + 1 : 0;
};

export function buildNumericCSVContent(projectName: string, participants: ExportDatasetParticipant[]): string {
  // Coletar todas as sessões extras (> 2) presentes nos dados
  const extraSessionNumbers = Array.from(
    new Set(
      participants.flatMap((p) => (p.sessions || []).map((s) => s.sessionNumber)).filter((n) => n > 2)
    )
  ).sort((a, b) => a - b);

  const headers = [
    'ID_PARTICIPANTE',
    'SEXO',
    'IDADE',
    'GRUPO_COD',
    'GRUPO_NOME',
    'S1_EVA_0H',
    'S1_EVA_1H',
    'S1_EVA_24H',
    'S1_EVA_48H',
    'S2_EVA_0H',
    'S2_EVA_1H',
    'S2_EVA_24H',
    'S2_EVA_48H',
    ...extraSessionNumbers.flatMap((n) => [
      `S${n}_EVA_0H`,
      `S${n}_EVA_1H`,
      `S${n}_EVA_24H`,
      `S${n}_EVA_48H`,
    ]),
    'S1_SGU_DIR',
    'S1_SGU_ESQ',
    'S2_SGU_DIR',
    'S2_SGU_ESQ',
    'R14_SGU_DIR',
    'R14_SGU_ESQ',
    'R30_SGU_DIR',
    'R30_SGU_ESQ',
    'DELTA_SGU_DIR',
    'DELTA_SGU_ESQ',
    // VITA Bleachedguide 3D-MASTER (SGU 1-29)
    'S1_VITA3D_DIR',
    'S1_VITA3D_ESQ',
    'S2_VITA3D_DIR',
    'S2_VITA3D_ESQ',
    'DELTA_VITA3D_DIR',
    'DELTA_VITA3D_ESQ',
    // VITA Easyshade Espectrofotômetro (CIELAB)
    'S1_EASY_L_DIR',
    'S1_EASY_A_DIR',
    'S1_EASY_B_DIR',
    'S1_EASY_L_ESQ',
    'S1_EASY_A_ESQ',
    'S1_EASY_B_ESQ',
    'S2_EASY_L_DIR',
    'S2_EASY_A_DIR',
    'S2_EASY_B_DIR',
    'S2_EASY_L_ESQ',
    'S2_EASY_A_ESQ',
    'S2_EASY_B_ESQ',
    'DELTA_E_DIR',
    'DELTA_E_ESQ',
    'DELTA_L_DIR',
    'DELTA_L_ESQ',
    'DELTA_B_DIR',
    'DELTA_B_ESQ',
    'EVENTO_ADVERSO_S1',
    'EVENTO_ADVERSO_S2',
    'ANALGESICO_S1',
    'ANALGESICO_S2',
    'RETENCAO_STATUS'
  ];

  const rows = participants.map((p) => {
    const s1 = p.sessions?.find((s) => s.sessionNumber === 1);
    const s2 = p.sessions?.find((s) => s.sessionNumber === 2);
    const r14 = p.sessions?.find((s) => s.sessionNumber === 3);
    const r30 = p.sessions?.find((s) => s.sessionNumber === 4);

    const sexCode = p.biologicalSex === 'Masculino' ? 1 : p.biologicalSex === 'Feminino' ? 2 : 3;

    let age = 'NA';
    if (p.dateOfBirth) {
      const b = new Date(p.dateOfBirth);
      const diff = Date.now() - b.getTime();
      age = Math.floor(diff / (1000 * 60 * 60 * 24 * 365.25)).toString();
    }

    let groupCode = 1;
    if (p.group) {
      const lower = p.group.toLowerCase();
      if (lower.includes('controle') || lower.includes('20%') || lower.includes('b')) {
        groupCode = 2;
      }
    }
    const groupName = p.group ? `"${p.group.replace(/"/g, '""')}"` : '"Pendente"';

    // Parse de dados multiescala armazenados em notas
    const s1Color = parseColorAssessmentData(s1?.notes);
    const s2Color = parseColorAssessmentData(s2?.notes);
    const r14Color = parseColorAssessmentData(r14?.notes);
    const r30Color = parseColorAssessmentData(r30?.notes);

    // VITA Classical (SGU 1-16)
    const s1SguR = s1?.shadeRight ? getVitaSGU(s1.shadeRight) : (s1Color?.vitaClassical?.sguRight ?? 'NA');
    const s1SguL = s1?.shadeLeft ? getVitaSGU(s1.shadeLeft) : (s1Color?.vitaClassical?.sguLeft ?? 'NA');
    const s2SguR = s2?.shadeRight ? getVitaSGU(s2.shadeRight) : (s2Color?.vitaClassical?.sguRight ?? 'NA');
    const s2SguL = s2?.shadeLeft ? getVitaSGU(s2.shadeLeft) : (s2Color?.vitaClassical?.sguLeft ?? 'NA');
    const r14SguR = r14?.shadeRight ? getVitaSGU(r14.shadeRight) : (r14Color?.vitaClassical?.sguRight ?? 'NA');
    const r14SguL = r14?.shadeLeft ? getVitaSGU(r14.shadeLeft) : (r14Color?.vitaClassical?.sguLeft ?? 'NA');
    const r30SguR = r30?.shadeRight ? getVitaSGU(r30.shadeRight) : (r30Color?.vitaClassical?.sguRight ?? 'NA');
    const r30SguL = r30?.shadeLeft ? getVitaSGU(r30.shadeLeft) : (r30Color?.vitaClassical?.sguLeft ?? 'NA');

    const latestR = r30SguR !== 'NA' ? r30SguR : (r14SguR !== 'NA' ? r14SguR : s2SguR);
    const latestL = r30SguL !== 'NA' ? r30SguL : (r14SguL !== 'NA' ? r14SguL : s2SguL);

    const deltaR = (s1SguR !== 'NA' && latestR !== 'NA') ? Number(s1SguR) - Number(latestR) : 'NA';
    const deltaL = (s1SguL !== 'NA' && latestL !== 'NA') ? Number(s1SguL) - Number(latestL) : 'NA';

    // VITA Bleachedguide 3D-MASTER (SGU 1-29)
    const s1Vita3dR = s1Color?.vita3D?.sguRight ?? 'NA';
    const s1Vita3dL = s1Color?.vita3D?.sguLeft ?? 'NA';
    const s2Vita3dR = s2Color?.vita3D?.sguRight ?? 'NA';
    const s2Vita3dL = s2Color?.vita3D?.sguLeft ?? 'NA';
    const r14Vita3dR = r14Color?.vita3D?.sguRight ?? 'NA';
    const r14Vita3dL = r14Color?.vita3D?.sguLeft ?? 'NA';
    const r30Vita3dR = r30Color?.vita3D?.sguRight ?? 'NA';
    const r30Vita3dL = r30Color?.vita3D?.sguLeft ?? 'NA';

    const latestVita3dR = r30Vita3dR !== 'NA' ? r30Vita3dR : (r14Vita3dR !== 'NA' ? r14Vita3dR : (s2Vita3dR !== 'NA' ? s2Vita3dR : 'NA'));
    const latestVita3dL = r30Vita3dL !== 'NA' ? r30Vita3dL : (r14Vita3dL !== 'NA' ? r14Vita3dL : (s2Vita3dL !== 'NA' ? s2Vita3dL : 'NA'));

    const delta3dR = (s1Vita3dR !== 'NA' && latestVita3dR !== 'NA') ? Number(s1Vita3dR) - Number(latestVita3dR) : 'NA';
    const delta3dL = (s1Vita3dL !== 'NA' && latestVita3dL !== 'NA') ? Number(s1Vita3dL) - Number(latestVita3dL) : 'NA';

    // VITA Easyshade Espectrofotômetro (L*, a*, b*)
    const s1EasyLR = s1Color?.easyshade?.rightL ?? 'NA';
    const s1EasyAR = s1Color?.easyshade?.rightA ?? 'NA';
    const s1EasyBR = s1Color?.easyshade?.rightB ?? 'NA';
    const s1EasyLL = s1Color?.easyshade?.leftL ?? 'NA';
    const s1EasyAL = s1Color?.easyshade?.leftA ?? 'NA';
    const s1EasyBL = s1Color?.easyshade?.leftB ?? 'NA';

    const s2EasyLR = s2Color?.easyshade?.rightL ?? 'NA';
    const s2EasyAR = s2Color?.easyshade?.rightA ?? 'NA';
    const s2EasyBR = s2Color?.easyshade?.rightB ?? 'NA';
    const s2EasyLL = s2Color?.easyshade?.leftL ?? 'NA';
    const s2EasyAL = s2Color?.easyshade?.leftA ?? 'NA';
    const s2EasyBL = s2Color?.easyshade?.leftB ?? 'NA';

    const latestEasy = (r30Color?.easyshade && r30Color.easyshade.rightL !== null) ? r30Color
      : (r14Color?.easyshade && r14Color.easyshade.rightL !== null) ? r14Color
      : s2Color;

    const latestEasyLR = latestEasy?.easyshade?.rightL ?? s2EasyLR;
    const latestEasyAR = latestEasy?.easyshade?.rightA ?? s2EasyAR;
    const latestEasyBR = latestEasy?.easyshade?.rightB ?? s2EasyBR;
    const latestEasyLL = latestEasy?.easyshade?.leftL ?? s2EasyLL;
    const latestEasyAL = latestEasy?.easyshade?.leftA ?? s2EasyAL;
    const latestEasyBL = latestEasy?.easyshade?.leftB ?? s2EasyBL;

    let deltaER: string | number = 'NA';
    let deltaLR: string | number = 'NA';
    let deltaBR: string | number = 'NA';
    if (s1EasyLR !== 'NA' && latestEasyLR !== 'NA' && s1EasyAR !== 'NA' && latestEasyAR !== 'NA' && s1EasyBR !== 'NA' && latestEasyBR !== 'NA') {
      const dL = Number(latestEasyLR) - Number(s1EasyLR);
      const da = Number(latestEasyAR) - Number(s1EasyAR);
      const db = Number(latestEasyBR) - Number(s1EasyBR);
      deltaLR = Number(dL.toFixed(2));
      deltaBR = Number(db.toFixed(2));
      deltaER = Number(Math.sqrt(dL * dL + da * da + db * db).toFixed(2));
    }

    let deltaEL: string | number = 'NA';
    let deltaLL: string | number = 'NA';
    let deltaBL: string | number = 'NA';
    if (s1EasyLL !== 'NA' && latestEasyLL !== 'NA' && s1EasyAL !== 'NA' && latestEasyAL !== 'NA' && s1EasyBL !== 'NA' && latestEasyBL !== 'NA') {
      const dL = Number(latestEasyLL) - Number(s1EasyLL);
      const da = Number(latestEasyAL) - Number(s1EasyAL);
      const db = Number(latestEasyBL) - Number(s1EasyBL);
      deltaLL = Number(dL.toFixed(2));
      deltaBL = Number(db.toFixed(2));
      deltaEL = Number(Math.sqrt(dL * dL + da * da + db * db).toFixed(2));
    }

    const advS1 = s1?.adverseEvents ? 1 : 0;
    const advS2 = s2?.adverseEvents ? 1 : 0;
    const analgS1 = s1?.notes?.includes('Analgésico: Sim') ? 1 : 0;
    const analgS2 = s2?.notes?.includes('Analgésico: Sim') ? 1 : 0;

    const retencao = p.status === 'EXCLUDED' ? 3 : (r30 || r14) ? 1 : 2;

    const extraValues = extraSessionNumbers.flatMap((n) => {
      const sn = p.sessions?.find((s) => s.sessionNumber === n);
      return [
        sn?.painScore0h ?? 'NA',
        sn?.painScore1h ?? 'NA',
        sn?.painScore24h ?? 'NA',
        sn?.painScore48h ?? 'NA',
      ];
    });

    return [
      p.researchCode,
      sexCode,
      age,
      groupCode,
      groupName,
      s1?.painScore0h ?? 'NA',
      s1?.painScore1h ?? 'NA',
      s1?.painScore24h ?? 'NA',
      s1?.painScore48h ?? 'NA',
      s2?.painScore0h ?? 'NA',
      s2?.painScore1h ?? 'NA',
      s2?.painScore24h ?? 'NA',
      s2?.painScore48h ?? 'NA',
      ...extraValues,
      s1SguR,
      s1SguL,
      s2SguR,
      s2SguL,
      r14SguR,
      r14SguL,
      r30SguR,
      r30SguL,
      deltaR,
      deltaL,
      s1Vita3dR,
      s1Vita3dL,
      s2Vita3dR,
      s2Vita3dL,
      delta3dR,
      delta3dL,
      s1EasyLR,
      s1EasyAR,
      s1EasyBR,
      s1EasyLL,
      s1EasyAL,
      s1EasyBL,
      s2EasyLR,
      s2EasyAR,
      s2EasyBR,
      s2EasyLL,
      s2EasyAL,
      s2EasyBL,
      deltaER,
      deltaEL,
      deltaLR,
      deltaLL,
      deltaBR,
      deltaBL,
      advS1,
      advS2,
      analgS1,
      analgS2,
      retencao
    ].join(',');
  });

  return [headers.join(','), ...rows].join('\n');
}

export function generateCodebookMarkdown(projectName: string): string {
  return `# DICIONÁRIO DE VARIÁVEIS & CODEBOOK CLÍNICO (SPSS / R / JAMOVI)
**Projeto:** ${projectName}  
**Instituição:** Universidade Estadual de Ponta Grossa (UEPG) - Departamento de Odontologia  
**Padrão Regulatório:** CNS 466/12, ICH-GCP E6(R2), 21 CFR Part 11  
**Arquivo de Dados Associado:** \`uepg_ensaio_clinico_numerico.csv\`  
**Codificação:** UTF-8 | Delimitador: Vírgula (,) | Missing Value: \`NA\` ou \`999\`

---

## 1. Dicionário Detalhado de Variáveis

| Nome da Variável | Rótulo / Descrição Clínica | Tipo de Dado | Escala de Medida | Valores / Categorias Codificadas | Instrumento de Coleta |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **ID_PARTICIPANTE** | Código Único Desidentificado do Voluntário | Alfanumérico | Nominal | Ex: P001, P002, P003... | Ficha de Triagem UEPG |
| **SEXO** | Sexo Biológico do Participante | Numérico | Nominal | \`1\` = Masculino<br>\`2\` = Feminino<br>\`3\` = Outro | Anamnese Clínica |
| **IDADE** | Idade do Participante em Anos Completos | Numérico | Escalar | 18 a 70 anos (ou \`NA\`) | Cálculo da Data de Nascimento |
| **GRUPO_COD** | Protocolo / Grupo de Clareamento Alocado | Numérico | Nominal | \`1\` = Grupo Teste / Intervenção Principal<br>\`2\` = Grupo Controle / Comparador Ativo | Randomização em Bloco |
| **S1_EVA_0H** | Dor/Sensibilidade Imediata Sessão 1 (0 horas) | Numérico | Escalar (0-10) | Contínuo de 0.0 a 10.0 (\`NA\` se ausente) | EVA Digital Contínua 100mm |
| **S1_EVA_1H** | Dor/Sensibilidade 1 hora pós-clareamento S1 | Numérico | Escalar (0-10) | Contínuo de 0.0 a 10.0 | Diário Remoto do Paciente |
| **S1_EVA_24H** | Dor/Sensibilidade 24 horas pós-clareamento S1 | Numérico | Escalar (0-10) | Contínuo de 0.0 a 10.0 | Diário Remoto do Paciente |
| **S1_EVA_48H** | Dor/Sensibilidade 48 horas pós-clareamento S1 | Numérico | Escalar (0-10) | Contínuo de 0.0 a 10.0 | Diário Remoto do Paciente |
| **S2_EVA_0H** | Dor/Sensibilidade Imediata Sessão 2 (0 horas) | Numérico | Escalar (0-10) | Contínuo de 0.0 a 10.0 | EVA Digital Contínua 100mm |
| **S2_EVA_1H** | Dor/Sensibilidade 1 hora pós-clareamento S2 | Numérico | Escalar (0-10) | Contínuo de 0.0 a 10.0 | Diário Remoto do Paciente |
| **S2_EVA_24H** | Dor/Sensibilidade 24 horas pós-clareamento S2 | Numérico | Escalar (0-10) | Contínuo de 0.0 a 10.0 | Diário Remoto do Paciente |
| **S2_EVA_48H** | Dor/Sensibilidade 48 horas pós-clareamento S2 | Numérico | Escalar (0-10) | Contínuo de 0.0 a 10.0 | Diário Remoto do Paciente |
| **S1_SGU_DIR** | Cor Baseline Hemi-arco Direito (13 ao 11) | Numérico | Ordinal (1-16) | 1=B1, 2=A1, 3=B2, 4=D2, 5=A2, 6=C1, 7=C2, 8=D4, 9=A3, 10=D3, 11=B3, 12=A3.5, 13=B4, 14=C3, 15=A4, 16=C4 | Escala Vita Classical Ordenada |
| **S1_SGU_ESQ** | Cor Baseline Hemi-arco Esquerdo (21 ao 23) | Numérico | Ordinal (1-16) | 1 a 16 (Ordem por Luminosidade) | Escala Vita Classical Ordenada |
| **S2_SGU_DIR** | Cor Sessão 2 Hemi-arco Direito | Numérico | Ordinal (1-16) | 1 a 16 | Escala Vita Classical Ordenada |
| **S2_SGU_ESQ** | Cor Sessão 2 Hemi-arco Esquerdo | Numérico | Ordinal (1-16) | 1 a 16 | Escala Vita Classical Ordenada |
| **R14_SGU_DIR** | Cor Retorno 14 Dias Hemi-arco Direito | Numérico | Ordinal (1-16) | 1 a 16 | Escala Vita Classical Ordenada |
| **R14_SGU_ESQ** | Cor Retorno 14 Dias Hemi-arco Esquerdo | Numérico | Ordinal (1-16) | 1 a 16 | Escala Vita Classical Ordenada |
| **R30_SGU_DIR** | Cor Retorno 30 Dias Hemi-arco Direito | Numérico | Ordinal (1-16) | 1 a 16 | Escala Vita Classical Ordenada |
| **R30_SGU_ESQ** | Cor Retorno 30 Dias Hemi-arco Esquerdo | Numérico | Ordinal (1-16) | 1 a 16 | Escala Vita Classical Ordenada |
| **DELTA_SGU_DIR** | Variação de Clareamento Hemi-arco Direito | Numérico | Escalar (Δ) | ΔSGU = S1_SGU_DIR - Último_SGU_DIR | Cálculo Matemático (Diferença) |
| **DELTA_SGU_ESQ** | Variação de Clareamento Hemi-arco Esquerdo | Numérico | Escalar (Δ) | ΔSGU = S1_SGU_ESQ - Último_SGU_ESQ | Cálculo Matemático (Diferença) |
| **EVENTO_ADVERSO_S1** | Presença de Reação Adversa na Sessão 1 | Numérico | Binário | \`0\` = Não<br>\`1\` = Sim (Queimação, Ulceração, etc.) | Farmacovigilância UEPG |
| **EVENTO_ADVERSO_S2** | Presença de Reação Adversa na Sessão 2 | Numérico | Binário | \`0\` = Não<br>\`1\` = Sim | Farmacovigilância UEPG |
| **ANALGESICO_S1** | Uso de Analgésico de Resgate pós-S1 | Numérico | Binário | \`0\` = Não ingeriu medicação<br>\`1\` = Ingeriu analgésico | Diário do Voluntário |
| **ANALGESICO_S2** | Uso de Analgésico de Resgate pós-S2 | Numérico | Binário | \`0\` = Não ingeriu medicação<br>\`1\` = Ingeriu analgésico | Diário do Voluntário |
| **RETENCAO_STATUS** | Status de Retenção CONSORT | Numérico | Ordinal | \`1\` = Protocolo Completo (Acompanhado até o fim)<br>\`2\` = Em Acompanhamento Ativo<br>\`3\` = Descontinuado / Excluído | Matriz CONSORT UEPG |

---

## 2. Convenção da Escala Vita Classical Ordenada por Luminosidade (SGU)
A guia de cores Vita Classical foi organizada pelo critério científico odontológico internacional de ordenação por valor/luminosidade decrescente:
1: **B1** | 2: **A1** | 3: **B2** | 4: **D2** | 5: **A2** | 6: **C1** | 7: **C2** | 8: **D4** |
9: **A3** | 10: **D3** | 11: **B3** | 12: **A3.5** | 13: **B4** | 14: **C3** | 15: **A4** | 16: **C4**

Cálculo de Eficácia Clareadora:  
\`ΔSGU = SGU(Baseline) - SGU(Final)\`. Valores positivos indicam clareamento efetivo.
`;
}

export function generateRAnalysisScript(projectName: string): string {
  return `# ==============================================================================
# SCRIPT DE ANÁLISE BIOESTATÍSTICA - ENSAIO CLÍNICO ODONTOLÓGICO
# Projeto: ${projectName}
# Instituição: Universidade Estadual de Ponta Grossa (UEPG)
# Metodologia: Boca Dividida (Split-Mouth) / Randomizado Duplo-Cego
# ==============================================================================

# 1. Carregamento de Pacotes
required_packages <- c("tidyverse", "rstatix", "ggpubr", "car", "emmeans", "lme4")
for (pkg in required_packages) {
  if (!require(pkg, character.only = TRUE)) {
    install.packages(pkg, dependencies = TRUE)
    library(pkg, character.only = TRUE)
  }
}

# 2. Leitura dos Dados Numéricos
df <- read.csv("uepg_ensaio_clinico_numerico.csv", na.strings = c("NA", "", "999"))

# Transformar variáveis categóricas em fatores com rótulos
df <- df %>%
  mutate(
    SEXO = factor(SEXO, levels = c(1, 2, 3), labels = c("Masculino", "Feminino", "Outro")),
    GRUPO_COD = factor(GRUPO_COD, levels = c(1, 2), labels = c("Grupo Teste", "Grupo Controle")),
    RETENCAO_STATUS = factor(RETENCAO_STATUS, levels = c(1, 2, 3), labels = c("Completo", "Em Andamento", "Descontinuado"))
  )

cat("--- ESTRUTURA DO BANCO DE DADOS ---\\n")
glimpse(df)

# ==============================================================================
# 3. ANÁLISE DE EFICÁCIA CLAREADORA (DELTA SGU - BOCA DIVIDIDA)
# ==============================================================================
cat("\\n--- RESUMO DESCRITIVO DE EFICÁCIA (ΔSGU) ---\\n")
summary_delta <- df %>%
  summarise(
    N = sum(!is.na(DELTA_SGU_DIR) & !is.na(DELTA_SGU_ESQ)),
    Media_Delta_Dir = mean(DELTA_SGU_DIR, na.rm = TRUE),
    DP_Delta_Dir = sd(DELTA_SGU_DIR, na.rm = TRUE),
    Media_Delta_Esq = mean(DELTA_SGU_ESQ, na.rm = TRUE),
    DP_Delta_Esq = sd(DELTA_SGU_ESQ, na.rm = TRUE),
    Dif_Media = mean(DELTA_SGU_DIR - DELTA_SGU_ESQ, na.rm = TRUE),
    DP_Dif = sd(DELTA_SGU_DIR - DELTA_SGU_ESQ, na.rm = TRUE)
  )
print(summary_delta)

# Teste de Normalidade das Diferenças Pareadas (Shapiro-Wilk)
dif_pareada <- df$DELTA_SGU_DIR - df$DELTA_SGU_ESQ
shapiro_res <- shapiro.test(na.omit(dif_pareada))
cat("\\nTeste de Normalidade de Shapiro-Wilk (Diferença Pareada): W =", shapiro_res$statistic, "p =", shapiro_res$p.value, "\\n")

# Comparação Pareada Boca Dividida (Direito vs Esquerdo)
if (shapiro_res$p.value > 0.05) {
  cat("\\n-> Distribuição Normal: Aplicando Teste t de Student Pareado...\\n")
  ttest_res <- t.test(df$DELTA_SGU_DIR, df$DELTA_SGU_ESQ, paired = TRUE)
  print(ttest_res)
} else {
  cat("\\n-> Distribuição Não-Normal: Aplicando Teste dos Postos Sinalizados de Wilcoxon...\\n")
  wilcox_res <- wilcox.test(df$DELTA_SGU_DIR, df$DELTA_SGU_ESQ, paired = TRUE)
  print(wilcox_res)
}

# ==============================================================================
# 4. CINÉTICA DA SENSIBILIDADE DENTINÁRIA (LONGITUDINAL EVA 0h, 1h, 24h, 48h)
# ==============================================================================
# Transformar dados de dor para formato longo (tidy)
pain_long <- df %>%
  select(ID_PARTICIPANTE, GRUPO_COD, S1_EVA_0H, S1_EVA_1H, S1_EVA_24H, S1_EVA_48H) %>%
  pivot_longer(
    cols = starts_with("S1_EVA"),
    names_to = "Momento",
    names_prefix = "S1_EVA_",
    values_to = "EVA"
  ) %>%
  mutate(
    Momento = factor(Momento, levels = c("0H", "1H", "24H", "48H"), labels = c("0h", "1h", "24h", "48h"))
  )

cat("\\n--- MÉDIAS DE SENSIBILIDADE EVA POR MOMENTO (SESSÃO 1) ---\\n")
pain_summary <- pain_long %>%
  group_by(Momento) %>%
  summarise(
    N = sum(!is.na(EVA)),
    Media = mean(EVA, na.rm = TRUE),
    DP = sd(EVA, na.rm = TRUE),
    Mediana = median(EVA, na.rm = TRUE),
    IQR = IQR(EVA, na.rm = TRUE)
  )
print(pain_summary)

# Modelo Linear de Efeitos Mistos para Medidas Repetidas no Tempo
pain_model <- lmer(EVA ~ Momento + (1|ID_PARTICIPANTE), data = pain_long)
cat("\\n--- ANOVA DO MODELO DE MEDIDAS REPETIDAS ---\\n")
print(Anova(pain_model, type = 3))

# Comparações Múltiplas Post-Hoc com Correção de Bonferroni
cat("\\n--- CONTRASTES POST-HOC (PAIRWISE BONFERRONI) ---\\n")
emmeans_pain <- emmeans(pain_model, ~ Momento)
print(contrast(emmeans_pain, method = "pairwise", adjust = "bonferroni"))

# ==============================================================================
# 5. GRÁFICOS DE PUBLICAÇÃO CIENTÍFICA (GGPLOT2)
# ==============================================================================
# Gráfico 1: Cinética de Dor com Intervalo de Confiança 95%
p1 <- ggplot(pain_summary, aes(x = Momento, y = Media, group = 1)) +
  geom_line(color = "#1d4ed8", size = 1.2) +
  geom_point(color = "#1d4ed8", size = 3.5) +
  geom_errorbar(aes(ymin = pmax(0, Media - 1.96 * (DP/sqrt(N))), ymax = Media + 1.96 * (DP/sqrt(N))), width = 0.15, color = "#1d4ed8") +
  theme_classic(base_size = 14) +
  labs(
    title = "Cinética Longitudinal da Sensibilidade Dentinária (EVA)",
    subtitle = "Média ± IC 95% ao longo de 48 horas pós-clareamento",
    x = "Tempo após Intervenção Clínica",
    y = "Escala Visual Analógica (EVA 0-10)"
  ) +
  ylim(0, 10)

# Gráfico 2: Comparação de Eficácia Clareadora Pareada
df_box <- df %>%
  select(ID_PARTICIPANTE, DELTA_SGU_DIR, DELTA_SGU_ESQ) %>%
  pivot_longer(cols = c(DELTA_SGU_DIR, DELTA_SGU_ESQ), names_to = "Lado", values_to = "Delta") %>%
  mutate(Lado = factor(Lado, levels = c("DELTA_SGU_DIR", "DELTA_SGU_ESQ"), labels = c("Direito", "Esquerdo")))

p2 <- ggplot(df_box, aes(x = Lado, y = Delta, fill = Lado)) +
  geom_boxplot(alpha = 0.6, outlier.shape = NA, width = 0.4) +
  geom_jitter(width = 0.1, size = 2, alpha = 0.7, color = "#334155") +
  scale_fill_manual(values = c("#10b981", "#6366f1")) +
  theme_classic(base_size = 14) +
  theme(legend.position = "none") +
  labs(
    title = "Eficácia Clareadora por Hemi-arco (Boca Dividida)",
    subtitle = "Variação na Guia Vita Classical (ΔSGU)",
    x = "Hemi-arco Avaliado",
    y = "ΔSGU (Unidades de Clareamento)"
  )

# Salvar gráficos em alta resolução (300 DPI) para artigo científico
ggsave("cinetica_dor_uepg.png", p1, width = 7, height = 5, dpi = 300)
ggsave("delta_sgu_pareado_uepg.png", p2, width = 6, height = 5, dpi = 300)

cat("\\n[UEPG] Análise concluída com sucesso! Gráficos salvos em PNG alta resolução.\\n")
`;
}

export function generateSPSSSyntaxScript(projectName: string): string {
  return `* ============================================================================== .
* SYNTAX DE ANÁLISE BIOESTATÍSTICA - IBM SPSS STATISTICS .
* Projeto: ${projectName} .
* Departamento de Odontologia - Universidade Estadual de Ponta Grossa (UEPG) .
* ============================================================================== .

* 1. Importação do Banco de Dados Numérico CSV .
GET DATA
  /TYPE=TXT
  /FILE='uepg_ensaio_clinico_numerico.csv'
  /DELIMITERS=","
  /QUALIFIER='"'
  /FIRSTCASE=2
  /VARIABLES=
    ID_PARTICIPANTE A12
    SEXO F1.0
    IDADE F3.0
    GRUPO_COD F1.0
    GRUPO_NOME A50
    S1_EVA_0H F4.1
    S1_EVA_1H F4.1
    S1_EVA_24H F4.1
    S1_EVA_48H F4.1
    S2_EVA_0H F4.1
    S2_EVA_1H F4.1
    S2_EVA_24H F4.1
    S2_EVA_48H F4.1
    S1_SGU_DIR F2.0
    S1_SGU_ESQ F2.0
    S2_SGU_DIR F2.0
    S2_SGU_ESQ F2.0
    R14_SGU_DIR F2.0
    R14_SGU_ESQ F2.0
    R30_SGU_DIR F2.0
    R30_SGU_ESQ F2.0
    DELTA_SGU_DIR F4.1
    DELTA_SGU_ESQ F4.1
    S1_VITA3D_DIR F2.0
    S1_VITA3D_ESQ F2.0
    S2_VITA3D_DIR F2.0
    S2_VITA3D_ESQ F2.0
    DELTA_VITA3D_DIR F4.1
    DELTA_VITA3D_ESQ F4.1
    S1_EASY_L_DIR F5.2
    S1_EASY_A_DIR F5.2
    S1_EASY_B_DIR F5.2
    S1_EASY_L_ESQ F5.2
    S1_EASY_A_ESQ F5.2
    S1_EASY_B_ESQ F5.2
    S2_EASY_L_DIR F5.2
    S2_EASY_A_DIR F5.2
    S2_EASY_B_DIR F5.2
    S2_EASY_L_ESQ F5.2
    S2_EASY_A_ESQ F5.2
    S2_EASY_B_ESQ F5.2
    DELTA_E_DIR F5.2
    DELTA_E_ESQ F5.2
    DELTA_L_DIR F5.2
    DELTA_L_ESQ F5.2
    DELTA_B_DIR F5.2
    DELTA_B_ESQ F5.2
    EVENTO_ADVERSO_S1 F1.0
    EVENTO_ADVERSO_S2 F1.0
    ANALGESICO_S1 F1.0
    ANALGESICO_S2 F1.0
    RETENCAO_STATUS F1.0.
CACHE.
EXECUTE.

* 2. Definição de Rótulos de Variáveis (Variable Labels) .
VARIABLE LABELS
  ID_PARTICIPANTE 'Código Único do Participante UEPG'
  SEXO 'Sexo Biológico'
  IDADE 'Idade em Anos'
  GRUPO_COD 'Grupo Alocado de Clareamento'
  GRUPO_NOME 'Identificação e Lateralidade do Grupo'
  S1_EVA_0H 'Sensibilidade Imediata Sessão 1 (0h)'
  S1_EVA_1H 'Sensibilidade 1 hora Sessão 1'
  S1_EVA_24H 'Sensibilidade 24 horas Sessão 1'
  S1_EVA_48H 'Sensibilidade 48 horas Sessão 1'
  DELTA_SGU_DIR 'Eficácia Clareadora ΔSGU Classical Direito'
  DELTA_SGU_ESQ 'Eficácia Clareadora ΔSGU Classical Esquerdo'
  DELTA_VITA3D_DIR 'Eficácia Clareadora ΔSGU VITA 3D Direito'
  DELTA_VITA3D_ESQ 'Eficácia Clareadora ΔSGU VITA 3D Esquerdo'
  DELTA_E_DIR 'Variação Total de Cor ΔE* Easyshade Direito'
  DELTA_E_ESQ 'Variação Total de Cor ΔE* Easyshade Esquerdo'
  DELTA_L_DIR 'Ganho de Luminosidade ΔL* Direito'
  DELTA_L_ESQ 'Ganho de Luminosidade ΔL* Esquerdo'
  DELTA_B_DIR 'Redução de Amarelamento Δb* Direito'
  DELTA_B_ESQ 'Redução de Amarelamento Δb* Esquerdo'
  RETENCAO_STATUS 'Status de Retenção CONSORT'.

* 3. Definição de Rótulos de Valores (Value Labels) .
VALUE LABELS
  SEXO 1 'Masculino' 2 'Feminino' 3 'Outro'
  /GRUPO_COD 1 'Grupo Teste' 2 'Grupo Controle'
  /EVENTO_ADVERSO_S1 0 'Ausente' 1 'Presente'
  /ANALGESICO_S1 0 'Não' 1 'Sim'
  /RETENCAO_STATUS 1 'Completo' 2 'Em Acompanhamento' 3 'Excluído'.
EXECUTE.

* 4. Estatística Descritiva Global .
DESCRIPTIVES VARIABLES=IDADE S1_EVA_0H S1_EVA_1H S1_EVA_24H S1_EVA_48H DELTA_SGU_DIR DELTA_SGU_ESQ
  /STATISTICS=MEAN STDDEV MIN MAX SEMEAN.

* 5. Teste t de Student Pareado (Boca Dividida: Delta SGU Direito vs Esquerdo) .
T-TEST PAIRS=DELTA_SGU_DIR WITH DELTA_SGU_ESQ (PAIRED)
  /CRITERIA=CI(.9500)
  /MISSING=ANALYSIS.

* 6. Análise de Variância de Medidas Repetidas (GLM Repeated Measures: EVA 0h, 1h, 24h, 48h) .
GLM S1_EVA_0H S1_EVA_1H S1_EVA_24H S1_EVA_48H
  /WSFACTOR=Tempo 4 Polynomial
  /MEASURE=EVA_Dor
  /METHOD=SSTYPE(3)
  /PLOT=PROFILE(Tempo)
  /EMMEANS=TABLES(Tempo) COMPARE ADJ(BONFERRONI)
  /PRINT=DESCRIPTIVE ETASQ HOMOGENEITY
  /CRITERIA=ALPHA(.05)
  /WSDESIGN=Tempo.

EXECUTE.
`;
}

export function generateGraphPadPrismFormat(projectName: string, participants: ExportDatasetParticipant[]): string {
  // Gera formato tabular compatível com colagem direta no GraphPad Prism
  let out = `## DADOS FORMATADOS PARA GRAPHPAD PRISM\n`;
  out += `## Projeto: ${projectName} - UEPG Odontologia\n\n`;

  out += `### TABELA 1: CINÉTICA DE DOR LONGITUDINAL - SESSÃO 1 (TABELA XY / GROUPED)\n`;
  out += `### X = Tempo em Horas | Linhas = Participantes | Valores = Escore EVA (0-10)\n`;
  out += `ParticipantID\tTime_0h\tTime_1h\tTime_24h\tTime_48h\n`;

  participants.forEach((p) => {
    const s1 = p.sessions?.find((s) => s.sessionNumber === 1);
    out += `${p.researchCode}\t${s1?.painScore0h ?? ''}\t${s1?.painScore1h ?? ''}\t${s1?.painScore24h ?? ''}\t${s1?.painScore48h ?? ''}\n`;
  });

  const hasS2 = participants.some((p) => p.sessions?.some((s) => s.sessionNumber === 2));
  if (hasS2) {
    out += `\n### TABELA 1B: CINÉTICA DE DOR LONGITUDINAL - SESSÃO 2 (TABELA XY / GROUPED)\n`;
    out += `ParticipantID\tTime_0h\tTime_1h\tTime_24h\tTime_48h\n`;
    participants.forEach((p) => {
      const s2 = p.sessions?.find((s) => s.sessionNumber === 2);
      out += `${p.researchCode}\t${s2?.painScore0h ?? ''}\t${s2?.painScore1h ?? ''}\t${s2?.painScore24h ?? ''}\t${s2?.painScore48h ?? ''}\n`;
    });
  }

  out += `\n### TABELA 2: EFICÁCIA CLAREADORA VITA CLASSICAL (COLUMN / PAIRED T-TEST)\n`;
  out += `### Coluna A = Hemi-arco Direito (ΔSGU) | Coluna B = Hemi-arco Esquerdo (ΔSGU)\n`;
  out += `ParticipantID\tDelta_Classical_Direito\tDelta_Classical_Esquerdo\n`;

  participants.forEach((p) => {
    const s1 = p.sessions?.find((s) => s.sessionNumber === 1);
    const s2 = p.sessions?.find((s) => s.sessionNumber === 2);
    const r14 = p.sessions?.find((s) => s.sessionNumber === 3);
    const r30 = p.sessions?.find((s) => s.sessionNumber === 4);

    const s1Color = parseColorAssessmentData(s1?.notes);
    const s2Color = parseColorAssessmentData(s2?.notes);
    const r14Color = parseColorAssessmentData(r14?.notes);
    const r30Color = parseColorAssessmentData(r30?.notes);

    const s1R = s1?.shadeRight ? getVitaSGU(s1.shadeRight) : (s1Color?.vitaClassical?.sguRight ?? 0);
    const s1L = s1?.shadeLeft ? getVitaSGU(s1.shadeLeft) : (s1Color?.vitaClassical?.sguLeft ?? 0);

    const latest = r30 || r14 || s2;
    const latestColor = r30Color || r14Color || s2Color;
    const latestR = latest?.shadeRight ? getVitaSGU(latest.shadeRight) : (latestColor?.vitaClassical?.sguRight ?? 0);
    const latestL = latest?.shadeLeft ? getVitaSGU(latest.shadeLeft) : (latestColor?.vitaClassical?.sguLeft ?? 0);

    const deltaR = (s1R > 0 && latestR > 0) ? (s1R - latestR) : '';
    const deltaL = (s1L > 0 && latestL > 0) ? (s1L - latestL) : '';

    out += `${p.researchCode}\t${deltaR}\t${deltaL}\n`;
  });

  out += `\n### TABELA 3: EFICÁCIA CLAREADORA VITA 3D BLEACHEDGUIDE (COLUMN / PAIRED T-TEST)\n`;
  out += `### Coluna A = Hemi-arco Direito (ΔSGU 3D) | Coluna B = Hemi-arco Esquerdo (ΔSGU 3D)\n`;
  out += `ParticipantID\tDelta_3D_Direito\tDelta_3D_Esquerdo\n`;

  participants.forEach((p) => {
    const s1 = p.sessions?.find((s) => s.sessionNumber === 1);
    const s2 = p.sessions?.find((s) => s.sessionNumber === 2);
    const r14 = p.sessions?.find((s) => s.sessionNumber === 3);
    const r30 = p.sessions?.find((s) => s.sessionNumber === 4);

    const s1Color = parseColorAssessmentData(s1?.notes);
    const latestColor = parseColorAssessmentData(r30?.notes || r14?.notes || s2?.notes);

    const s1_3dR = s1Color?.vita3D?.sguRight ?? 0;
    const s1_3dL = s1Color?.vita3D?.sguLeft ?? 0;
    const latest_3dR = latestColor?.vita3D?.sguRight ?? 0;
    const latest_3dL = latestColor?.vita3D?.sguLeft ?? 0;

    const deltaR = (s1_3dR > 0 && latest_3dR > 0) ? (s1_3dR - latest_3dR) : '';
    const deltaL = (s1_3dL > 0 && latest_3dL > 0) ? (s1_3dL - latest_3dL) : '';

    out += `${p.researchCode}\t${deltaR}\t${deltaL}\n`;
  });

  out += `\n### TABELA 4: ESPECTROFOTOMETRIA VITA EASYSHADE (ΔE* CIELAB)\n`;
  out += `### Coluna A = ΔE* Hemi-arco Direito | Coluna B = ΔE* Hemi-arco Esquerdo\n`;
  out += `ParticipantID\tDelta_E_Direito\tDelta_E_Esquerdo\n`;

  participants.forEach((p) => {
    const s1 = p.sessions?.find((s) => s.sessionNumber === 1);
    const s2 = p.sessions?.find((s) => s.sessionNumber === 2);
    const r14 = p.sessions?.find((s) => s.sessionNumber === 3);
    const r30 = p.sessions?.find((s) => s.sessionNumber === 4);

    const s1Color = parseColorAssessmentData(s1?.notes);
    const latestColor = parseColorAssessmentData(r30?.notes || r14?.notes || s2?.notes);

    let dE_R = '';
    let dE_L = '';

    if (
      s1Color?.easyshade?.rightL !== undefined && s1Color?.easyshade?.rightL !== null &&
      latestColor?.easyshade?.rightL !== undefined && latestColor?.easyshade?.rightL !== null
    ) {
      const dL = Number(latestColor.easyshade.rightL) - Number(s1Color.easyshade.rightL);
      const da = Number(latestColor.easyshade.rightA ?? 0) - Number(s1Color.easyshade.rightA ?? 0);
      const db = Number(latestColor.easyshade.rightB ?? 0) - Number(s1Color.easyshade.rightB ?? 0);
      dE_R = Math.sqrt(dL * dL + da * da + db * db).toFixed(2);
    }

    if (
      s1Color?.easyshade?.leftL !== undefined && s1Color?.easyshade?.leftL !== null &&
      latestColor?.easyshade?.leftL !== undefined && latestColor?.easyshade?.leftL !== null
    ) {
      const dL = Number(latestColor.easyshade.leftL) - Number(s1Color.easyshade.leftL);
      const da = Number(latestColor.easyshade.leftA ?? 0) - Number(s1Color.easyshade.leftA ?? 0);
      const db = Number(latestColor.easyshade.leftB ?? 0) - Number(s1Color.easyshade.leftB ?? 0);
      dE_L = Math.sqrt(dL * dL + da * da + db * db).toFixed(2);
    }

    out += `${p.researchCode}\t${dE_R}\t${dE_L}\n`;
  });

  return out;
}

export function generateCodebookText(projectName: string): string {
  return `================================================================================
DICIONÁRIO DE VARIÁVEIS & CODEBOOK CLÍNICO (SPSS / R / JAMOVI)
Projeto: ${projectName}
Instituição: Universidade Estadual de Ponta Grossa (UEPG) - Departamento de Odontologia
Conformidade: CNS 466/12, ICH-GCP E6(R2), 21 CFR Part 11
Arquivo Associado: uepg_ensaio_clinico_numerico.csv
Codificação: UTF-8 | Delimitador: Vírgula (,) | Missing Value: NA ou 999
================================================================================

1. VARIÁVEIS DEMOGRÁFICAS & DESENHO
--------------------------------------------------------------------------------
- ID_PARTICIPANTE: Código único desidentificado do participante (Ex: P001, P002...)
- SEXO: Sexo biológico (1 = Masculino, 2 = Feminino, 3 = Outro)
- IDADE: Idade em anos completos calculada a partir da data de nascimento
- GRUPO_COD: Protocolo alocado (1 = Grupo Teste / Intervenção, 2 = Grupo Controle)
- RETENCAO_STATUS: Status CONSORT (1 = Completo, 2 = Em Acompanhamento, 3 = Descontinuado/Excluído)

2. DESFECHOS DE SENSIBILIDADE DENTINÁRIA (EVA 0 a 10 mm)
--------------------------------------------------------------------------------
- S1_EVA_0H: Sensibilidade imediata pós-sessão 1 (0 horas)
- S1_EVA_1H: Sensibilidade 1 hora pós-sessão 1
- S1_EVA_24H: Sensibilidade 24 horas pós-sessão 1
- S1_EVA_48H: Sensibilidade 48 horas pós-sessão 1
- S2_EVA_0H: Sensibilidade imediata pós-sessão 2 (0 horas)
- S2_EVA_1H: Sensibilidade 1 hora pós-sessão 2
- S2_EVA_24H: Sensibilidade 24 horas pós-sessão 2
- S2_EVA_48H: Sensibilidade 48 horas pós-sessão 2

3. EFICÁCIA CLAREADORA (VITA CLASSICAL, VITA 3D E EASYSHADE)
--------------------------------------------------------------------------------
A) VITA Classical (SGU 1 a 16 ordenado por luminosidade):
   1=B1, 2=A1, 3=B2, 4=D2, 5=A2, 6=C1, 7=C2, 8=D4,
   9=A3, 10=D3, 11=B3, 12=A3.5, 13=B4, 14=C3, 15=A4, 16=C4
   - S1_SGU_DIR / S1_SGU_ESQ: Cor inicial baseline
   - S2_SGU_DIR / S2_SGU_ESQ: Cor na sessão 2
   - DELTA_SGU_DIR / DELTA_SGU_ESQ: Variação de clareamento (S1 - Último)

B) VITA Bleachedguide 3D-MASTER (SGU 1 a 29):
   - S1_VITA3D_DIR / S1_VITA3D_ESQ: SGU baseline (1=0M1 a 29=5M3+)
   - S2_VITA3D_DIR / S2_VITA3D_ESQ: SGU pós-clareamento
   - DELTA_VITA3D_DIR / DELTA_VITA3D_ESQ: ΔSGU 3D (Baseline - Pós)

C) VITA Easyshade Espectrofotômetro (Coordenadas CIELAB):
   - S1_EASY_L/A/B_DIR e ESQ: Coordenadas baseline L*, a*, b*
   - S2_EASY_L/A/B_DIR e ESQ: Coordenadas pós-clareamento
   - DELTA_E_DIR / DELTA_E_ESQ: Variação total de cor ΔE* = sqrt(ΔL² + Δa² + Δb²)
   - DELTA_L_DIR / DELTA_L_ESQ: Ganho de luminosidade (+ = mais claro)
   - DELTA_B_DIR / DELTA_B_ESQ: Redução de amarelamento (- = menos amarelo)

4. FARMACOVIGILÂNCIA E SEGURANÇA CLÍNICA
--------------------------------------------------------------------------------
- EVENTO_ADVERSO_S1 / S2: Presença de eventos adversos (0 = Ausente, 1 = Presente)
- ANALGESICO_S1 / S2: Ingestão de analgésico de resgate (0 = Não, 1 = Sim)
`;
}

// ============================================================================
// EXPORTAÇÃO MODELO GRUPO DE PESQUISA UEPG (6 SEÇÕES EMPILHADAS EM CSV)
// Baseado no padrão: Geral | SGU | WID FINAL | SD VAS | IG VAS | EEO
// ============================================================================

/**
 * Índice de Clareamento para Odontologia (WID - Pérez et al., 2016)
 * WID = 0.511*L* - 2.324*a* - 1.100*b*
 */
export function calculateWID(L: number, a: number, b: number): number {
  return 0.511 * L - 2.324 * a - 1.1 * b;
}

/**
 * Diferença de cor CIELAB 1976 (ΔEab)
 */
export function calculateDeltaEab(
  L1: number,
  a1: number,
  b1: number,
  L2: number,
  a2: number,
  b2: number
): number {
  const dL = L2 - L1;
  const da = a2 - a1;
  const db = b2 - b1;
  return Math.sqrt(dL * dL + da * da + db * db);
}

/**
 * Diferença de cor CIEDE2000 (ΔE00 - Sharma, Wu & Dalal, 2005; kL=kC=kH=1)
 */
export function calculateDeltaE2000(
  L1: number,
  a1: number,
  b1: number,
  L2: number,
  a2: number,
  b2: number
): number {
  const deg2rad = (deg: number) => (deg * Math.PI) / 180;
  const rad2deg = (rad: number) => (rad * 180) / Math.PI;

  const C1 = Math.sqrt(a1 * a1 + b1 * b1);
  const C2 = Math.sqrt(a2 * a2 + b2 * b2);
  const Cbar = (C1 + C2) / 2;
  const Cbar7 = Math.pow(Cbar, 7);
  const G = 0.5 * (1 - Math.sqrt(Cbar7 / (Cbar7 + Math.pow(25, 7))));

  const a1p = (1 + G) * a1;
  const a2p = (1 + G) * a2;
  const C1p = Math.sqrt(a1p * a1p + b1 * b1);
  const C2p = Math.sqrt(a2p * a2p + b2 * b2);

  const hp = (b: number, ap: number) => {
    if (b === 0 && ap === 0) return 0;
    const angle = rad2deg(Math.atan2(b, ap));
    return angle >= 0 ? angle : angle + 360;
  };

  const h1p = hp(b1, a1p);
  const h2p = hp(b2, a2p);

  const dLp = L2 - L1;
  const dCp = C2p - C1p;

  let dhp = 0;
  if (C1p * C2p !== 0) {
    const diff = h2p - h1p;
    if (Math.abs(diff) <= 180) dhp = diff;
    else if (diff > 180) dhp = diff - 360;
    else dhp = diff + 360;
  }

  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin(deg2rad(dhp / 2));

  const Lbarp = (L1 + L2) / 2;
  const Cbarp = (C1p + C2p) / 2;

  let hbarp = h1p + h2p;
  if (C1p * C2p !== 0) {
    if (Math.abs(h1p - h2p) <= 180) hbarp = (h1p + h2p) / 2;
    else if (h1p + h2p < 360) hbarp = (h1p + h2p + 360) / 2;
    else hbarp = (h1p + h2p - 360) / 2;
  }

  const T =
    1 -
    0.17 * Math.cos(deg2rad(hbarp - 30)) +
    0.24 * Math.cos(deg2rad(2 * hbarp)) +
    0.32 * Math.cos(deg2rad(3 * hbarp + 6)) -
    0.2 * Math.cos(deg2rad(4 * hbarp - 63));

  const dTheta = 30 * Math.exp(-Math.pow((hbarp - 275) / 25, 2));
  const Cbarp7 = Math.pow(Cbarp, 7);
  const RC = 2 * Math.sqrt(Cbarp7 / (Cbarp7 + Math.pow(25, 7)));

  const LbarpMinus50Sq = Math.pow(Lbarp - 50, 2);
  const SL = 1 + (0.015 * LbarpMinus50Sq) / Math.sqrt(20 + LbarpMinus50Sq);
  const SC = 1 + 0.045 * Cbarp;
  const SH = 1 + 0.015 * Cbarp * T;
  const RT = -Math.sin(deg2rad(2 * dTheta)) * RC;

  const termL = dLp / SL;
  const termC = dCp / SC;
  const termH = dHp / SH;

  return Math.sqrt(termL * termL + termC * termC + termH * termH + RT * termC * termH);
}

function csvEscapeCell(val: string | number | null | undefined): string {
  if (val === null || val === undefined || val === '') return '';
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return '';
    // Formato decimal brasileiro (vírgula) para abrir nativamente como número no Excel PT-BR com delimitador ';'
    const rounded = Math.round(val * 100) / 100;
    return String(rounded).replace('.', ',');
  }
  const str = String(val).replace(/\r?\n/g, ' ').trim();
  if (str.includes(';') || str.includes('"')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function calcMean(values: Array<number | null | undefined>): number | null {
  const nums = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (nums.length === 0) return null;
  return nums.reduce((acc, v) => acc + v, 0) / nums.length;
}

function calcSD(values: Array<number | null | undefined>): number | null {
  const nums = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (nums.length < 2) return null;
  const mean = nums.reduce((acc, v) => acc + v, 0) / nums.length;
  const variance = nums.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / (nums.length - 1);
  return Math.sqrt(variance);
}

function getAgeYears(dateOfBirth?: string | null): number | null {
  if (!dateOfBirth) return null;
  const d = new Date(dateOfBirth);
  if (Number.isNaN(d.getTime())) return null;
  const diff = Date.now() - d.getTime();
  return Math.floor(diff / (1000 * 60 * 60 * 24 * 365.25));
}

function getSexShort(biologicalSex?: string | null): string {
  const s = (biologicalSex || '').trim().toLowerCase();
  if (s.startsWith('m')) return 'M';
  if (s.startsWith('f')) return 'F';
  return biologicalSex || '';
}

function getNumericGingivalScore(val?: string | null): number | null {
  if (!val) return null;
  const trimmed = val.trim();
  const parsed = Number(trimmed.replace(',', '.'));
  if (!Number.isNaN(parsed) && trimmed !== '') return parsed;
  const lower = trimmed.toLowerCase();
  if (lower.includes('ausente') || lower === 'nenhuma' || lower === 'não' || lower === 'nao') return 0;
  if (lower.includes('leve')) return 1;
  if (lower.includes('moderad')) return 2;
  if (lower.includes('sever') || lower.includes('intens')) return 3;
  return null;
}

function extractTimepointSessions(p: ExportDatasetParticipant) {
  const sessions = [...(p.sessions || [])].sort((a, b) => a.sessionNumber - b.sessionNumber);
  const byNum = (n: number) => sessions.find((s) => s.sessionNumber === n);
  const hasBaseline0 = Boolean(byNum(0));
  return {
    inicial: hasBaseline0 ? byNum(0) : byNum(1),
    sessao1: hasBaseline0 ? byNum(1) : byNum(2),
    sessao2: hasBaseline0 ? byNum(2) : byNum(3),
    mes1: hasBaseline0 ? (byNum(4) || byNum(3)) : byNum(4),
    s1Raw: byNum(1),
    s2Raw: byNum(2),
  };
}

function extractVitaClassicalSGU(session?: NonNullable<ExportDatasetParticipant['sessions']>[number]): number | null {
  if (!session) return null;
  if (session.shadeRight) {
    const v = getVitaSGU(session.shadeRight);
    if (v > 0) return v;
  }
  if (session.shadeLeft) {
    const v = getVitaSGU(session.shadeLeft);
    if (v > 0) return v;
  }
  const color = parseColorAssessmentData(session.notes);
  const sgu = color?.vitaClassical?.sguRight ?? color?.vitaClassical?.sguLeft;
  return typeof sgu === 'number' && sgu > 0 ? sgu : null;
}

function extractVita3DSGU(session?: NonNullable<ExportDatasetParticipant['sessions']>[number]): number | null {
  if (!session) return null;
  const color = parseColorAssessmentData(session.notes);
  const sgu = color?.vita3D?.sguRight ?? color?.vita3D?.sguLeft;
  return typeof sgu === 'number' && sgu > 0 ? sgu : null;
}

function extractEasyshadeLAB(
  session?: NonNullable<ExportDatasetParticipant['sessions']>[number]
): { L: number; a: number; b: number } | null {
  if (!session) return null;
  const color = parseColorAssessmentData(session.notes);
  const e = color?.easyshade;
  if (!e) return null;
  if (e.rightL !== null && e.rightL !== undefined && e.rightA !== null && e.rightA !== undefined && e.rightB !== null && e.rightB !== undefined) {
    return { L: Number(e.rightL), a: Number(e.rightA), b: Number(e.rightB) };
  }
  if (e.leftL !== null && e.leftL !== undefined && e.leftA !== null && e.leftA !== undefined && e.leftB !== null && e.leftB !== undefined) {
    return { L: Number(e.leftL), a: Number(e.leftA), b: Number(e.leftB) };
  }
  return null;
}

function extractEEOScores(
  p: ExportDatasetParticipant,
  forms: ExportTemplateForm[]
): { inicial: Array<number | null>; final: Array<number | null> } {
  const empty = { inicial: Array(8).fill(null), final: Array(8).fill(null) };
  const eeoFormIds = new Set(
    forms
      .filter((f) => /eeo|oes|est[eé]tic|satisfa[cç]/i.test(f.title))
      .map((f) => f.id)
  );
  if (eeoFormIds.size === 0 || !p.responses || p.responses.length === 0) return empty;

  const matching = p.responses
    .filter((r) => eeoFormIds.has(r.formId))
    .sort((a, b) => new Date(a.submittedAt || 0).getTime() - new Date(b.submittedAt || 0).getTime());

  if (matching.length === 0) return empty;

  const parseNumericAnswers = (answersJson: string): Array<number | null> => {
    try {
      const parsed = JSON.parse(answersJson || '{}');
      const vals: Array<number | null> = [];
      for (const v of Object.values(parsed)) {
        if (typeof v === 'number' && Number.isFinite(v)) {
          vals.push(v);
        } else if (typeof v === 'string' && v.trim() !== '') {
          const n = Number(v.trim().replace(',', '.'));
          if (!Number.isNaN(n)) vals.push(n);
        }
      }
      const padded = vals.slice(0, 8);
      while (padded.length < 8) padded.push(null);
      return padded;
    } catch {
      return Array(8).fill(null);
    }
  };

  const inicial = parseNumericAnswers(matching[0].answersJson);
  const final = matching.length > 1 ? parseNumericAnswers(matching[matching.length - 1].answersJson) : Array(8).fill(null);
  return { inicial, final };
}

/**
 * Gera o CSV completo no padrão da Planilha Modelo do Grupo de Pesquisa UEPG
 * com as 6 seções empilhadas: Geral, SGU, WID FINAL, SD VAS, IG VAS e EEO,
 * agrupadas por tratamento/grupo com cálculo automático de Média e DP.
 */
export function buildUepgTemplateCSV(
  projectName: string,
  participants: ExportDatasetParticipant[],
  options: UepgTemplateCSVOptions = {}
): string {
  const includeName = Boolean(options.includeParticipantName);
  const forms = options.forms || [];
  const lines: string[] = [];
  const pushRow = (cells: Array<string | number | null | undefined>) => {
    lines.push(cells.map(csvEscapeCell).join(';'));
  };

  // Agrupar participantes por tratamento (ex: Grupo A, Grupo B, Não Alocado)
  const groupMap = new Map<string, ExportDatasetParticipant[]>();
  for (const p of participants) {
    const key = (p.group || 'Não Alocado').trim();
    if (!groupMap.has(key)) groupMap.set(key, []);
    groupMap.get(key)!.push(p);
  }
  const sortedGroups = Array.from(groupMap.entries()).sort(([a], [b]) => {
    if (a === 'Não Alocado') return 1;
    if (b === 'Não Alocado') return -1;
    return a.localeCompare(b, 'pt-BR');
  });

  // Cabeçalho institucional do arquivo
  pushRow([`PLANILHA MODELO DE PESQUISA CLÍNICA UEPG - ${projectName}`]);
  pushRow([`Gerado em: ${new Date().toLocaleDateString('pt-BR')} ${new Date().toLocaleTimeString('pt-BR')}`, `Total de Participantes: ${participants.length}`, includeName ? 'Modo: Identificado (Pesquisador)' : 'Modo: Desidentificado (GCP/CEP)']);
  pushRow([]);

  // ==========================================================================
  // SEÇÃO 1: GERAL
  // ==========================================================================
  pushRow(['=== SEÇÃO 1: GERAL (DADOS DEMOGRÁFICOS E RANDOMIZAÇÃO) ===']);
  const groupSummary = sortedGroups.map(([g, list]) => `${g}: ${list.length}`);
  pushRow(['Resumo por Grupo:', ...groupSummary]);

  const geralHeader = includeName
    ? ['Número', 'Código', 'Nome', 'Idade', 'Gênero', 'Randomização / Tratamento', 'Status']
    : ['Número', 'Código', 'Idade', 'Gênero', 'Randomização / Tratamento', 'Status'];
  pushRow(geralHeader);

  participants.forEach((p, idx) => {
    const age = getAgeYears(p.dateOfBirth);
    const base = includeName
      ? [idx + 1, p.researchCode, p.fullName || '', age, getSexShort(p.biologicalSex), p.group || 'Não Alocado', p.status]
      : [idx + 1, p.researchCode, age, getSexShort(p.biologicalSex), p.group || 'Não Alocado', p.status];
    pushRow(base);
  });

  const allAges = participants.map((p) => getAgeYears(p.dateOfBirth));
  pushRow(
    includeName
      ? ['', 'Média', '', calcMean(allAges), '', '', '']
      : ['', 'Média', calcMean(allAges), '', '', '']
  );
  pushRow(
    includeName
      ? ['', 'DP', '', calcSD(allAges), '', '', '']
      : ['', 'DP', calcSD(allAges), '', '', '']
  );
  pushRow([]);

  // ==========================================================================
  // SEÇÃO 2: SGU (ESCALA VITA CLASSICAL + VITA BLEACHEDGUIDE 3D-MASTER)
  // ==========================================================================
  pushRow(['=== SEÇÃO 2: SGU (ESCALA VITA CLASSICAL E VITA BLEACHEDGUIDE 3D-MASTER) ===']);

  const idHeaders = includeName ? ['Código', 'Nome', 'Número', 'Tratamento'] : ['Código', 'Número', 'Tratamento'];
  const idPadLen = idHeaders.length;

  for (const [groupName, groupParticipants] of sortedGroups) {
    pushRow([`ESCALA VITA CLASSICAL - ${groupName}`, ...Array(idPadLen + 6).fill(''), `ESCALA VITA BLEACHEDGUIDE 3D - ${groupName}`]);
    pushRow([
      ...idHeaders,
      'INICIAL', '1ª SESSÃO', 'ΔSGU1', '2ª SESSÃO', 'ΔSGU2', '1 MÊS', 'ΔSGU3',
      '',
      'INICIAL (3D)', '1ª SESSÃO (3D)', 'ΔSGU1 (3D)', '2ª SESSÃO (3D)', 'ΔSGU2 (3D)', '1 MÊS (3D)', 'ΔSGU3 (3D)',
    ]);

    const cols: Array<Array<number | null>> = Array.from({ length: 14 }, () => []);

    groupParticipants.forEach((p, idx) => {
      const tp = extractTimepointSessions(p);
      const cInit = extractVitaClassicalSGU(tp.inicial);
      const cS1 = extractVitaClassicalSGU(tp.sessao1);
      const cS2 = extractVitaClassicalSGU(tp.sessao2);
      const cM1 = extractVitaClassicalSGU(tp.mes1);
      const cD1 = cInit !== null && cS1 !== null ? cInit - cS1 : null;
      const cD2 = cInit !== null && cS2 !== null ? cInit - cS2 : null;
      const cD3 = cInit !== null && cM1 !== null ? cInit - cM1 : null;

      const vInit = extractVita3DSGU(tp.inicial);
      const vS1 = extractVita3DSGU(tp.sessao1);
      const vS2 = extractVita3DSGU(tp.sessao2);
      const vM1 = extractVita3DSGU(tp.mes1);
      const vD1 = vInit !== null && vS1 !== null ? vInit - vS1 : null;
      const vD2 = vInit !== null && vS2 !== null ? vInit - vS2 : null;
      const vD3 = vInit !== null && vM1 !== null ? vInit - vM1 : null;

      const vals = [cInit, cS1, cD1, cS2, cD2, cM1, cD3, vInit, vS1, vD1, vS2, vD2, vM1, vD3];
      vals.forEach((v, i) => cols[i].push(v));

      const idCells = includeName
        ? [p.researchCode, p.fullName || '', idx + 1, groupName]
        : [p.researchCode, idx + 1, groupName];

      pushRow([...idCells, ...vals.slice(0, 7), '', ...vals.slice(7)]);
    });

    const meanLabel = [...Array(idPadLen - 1).fill(''), 'Média'];
    const sdLabel = [...Array(idPadLen - 1).fill(''), 'DP'];
    pushRow([...meanLabel, ...cols.slice(0, 7).map(calcMean), '', ...cols.slice(7).map(calcMean)]);
    pushRow([...sdLabel, ...cols.slice(0, 7).map(calcSD), '', ...cols.slice(7).map(calcSD)]);
    pushRow([]);
  }

  // ==========================================================================
  // SEÇÃO 3: WID FINAL (ESPECTROFOTOMETRIA VITA EASYSHADE - CIELAB, WID, ΔEab, ΔE00)
  // ==========================================================================
  pushRow(['=== SEÇÃO 3: WID FINAL (ESPECTROFOTOMETRIA VITA EASYSHADE - CIELAB / WID / ΔEab / ΔE00) ===']);
  pushRow(['Constantes WID (Pérez et al.):', 'kL = 0,511', 'ka = 2,324', 'kb = 1,100', 'Fórmula: WID = 0,511*L - 2,324*a - 1,100*b']);

  for (const [groupName, groupParticipants] of sortedGroups) {
    pushRow([`GRUPO: ${groupName}`]);
    pushRow([
      ...idHeaders,
      'L_Inicial', 'a_Inicial', 'b_Inicial', 'WID_Inicial',
      'L_1ªSessão', 'a_1ªSessão', 'b_1ªSessão', 'WID_1ªSessão', 'ΔEab_1ªSessão', 'ΔE00_1ªSessão',
      'L_2ªSessão', 'a_2ªSessão', 'b_2ªSessão', 'WID_2ªSessão', 'ΔEab_2ªSessão', 'ΔE00_2ªSessão',
      'L_1Mês', 'a_1Mês', 'b_1Mês', 'WID_1Mês', 'ΔEab_1Mês', 'ΔE00_1Mês',
    ]);

    const cols: Array<Array<number | null>> = Array.from({ length: 22 }, () => []);

    groupParticipants.forEach((p, idx) => {
      const tp = extractTimepointSessions(p);
      const lab0 = extractEasyshadeLAB(tp.inicial);
      const lab1 = extractEasyshadeLAB(tp.sessao1);
      const lab2 = extractEasyshadeLAB(tp.sessao2);
      const lab3 = extractEasyshadeLAB(tp.mes1);

      const wid0 = lab0 ? calculateWID(lab0.L, lab0.a, lab0.b) : null;

      const wid1 = lab1 ? calculateWID(lab1.L, lab1.a, lab1.b) : null;
      const dEab1 = lab0 && lab1 ? calculateDeltaEab(lab0.L, lab0.a, lab0.b, lab1.L, lab1.a, lab1.b) : null;
      const dE001 = lab0 && lab1 ? calculateDeltaE2000(lab0.L, lab0.a, lab0.b, lab1.L, lab1.a, lab1.b) : null;

      const wid2 = lab2 ? calculateWID(lab2.L, lab2.a, lab2.b) : null;
      const dEab2 = lab0 && lab2 ? calculateDeltaEab(lab0.L, lab0.a, lab0.b, lab2.L, lab2.a, lab2.b) : null;
      const dE002 = lab0 && lab2 ? calculateDeltaE2000(lab0.L, lab0.a, lab0.b, lab2.L, lab2.a, lab2.b) : null;

      const wid3 = lab3 ? calculateWID(lab3.L, lab3.a, lab3.b) : null;
      const dEab3 = lab0 && lab3 ? calculateDeltaEab(lab0.L, lab0.a, lab0.b, lab3.L, lab3.a, lab3.b) : null;
      const dE003 = lab0 && lab3 ? calculateDeltaE2000(lab0.L, lab0.a, lab0.b, lab3.L, lab3.a, lab3.b) : null;

      const vals: Array<number | null> = [
        lab0?.L ?? null, lab0?.a ?? null, lab0?.b ?? null, wid0,
        lab1?.L ?? null, lab1?.a ?? null, lab1?.b ?? null, wid1, dEab1, dE001,
        lab2?.L ?? null, lab2?.a ?? null, lab2?.b ?? null, wid2, dEab2, dE002,
        lab3?.L ?? null, lab3?.a ?? null, lab3?.b ?? null, wid3, dEab3, dE003,
      ];
      vals.forEach((v, i) => cols[i].push(v));

      const idCells = includeName
        ? [p.researchCode, p.fullName || '', idx + 1, groupName]
        : [p.researchCode, idx + 1, groupName];
      pushRow([...idCells, ...vals]);
    });

    const meanLabel = [...Array(idPadLen - 1).fill(''), 'Média'];
    const sdLabel = [...Array(idPadLen - 1).fill(''), 'DP'];
    pushRow([...meanLabel, ...cols.map(calcMean)]);
    pushRow([...sdLabel, ...cols.map(calcSD)]);
    pushRow([]);
  }

  // ==========================================================================
  // SEÇÃO 4: SD VAS (SENSIBILIDADE DENTÁRIA - EVA 0-10)
  // ==========================================================================
  pushRow(['=== SEÇÃO 4: SD VAS (SENSIBILIDADE DENTÁRIA - ESCALA VISUAL ANALÓGICA 0-10) ===']);

  for (const [groupName, groupParticipants] of sortedGroups) {
    pushRow([`GRUPO: ${groupName}`]);
    pushRow([
      ...idHeaders,
      'S1_Imediato (0h)', 'S1_1h', 'S1_24h', 'S1_48h',
      'S2_Imediato (0h)', 'S2_1h', 'S2_24h', 'S2_48h',
      'MAIOR ESCORE', 'Risco (0=Não / 1=Sim)',
    ]);

    const cols: Array<Array<number | null>> = Array.from({ length: 10 }, () => []);

    groupParticipants.forEach((p, idx) => {
      const { s1Raw, s2Raw } = extractTimepointSessions(p);
      const scores: Array<number | null> = [
        s1Raw?.painScore0h ?? null,
        s1Raw?.painScore1h ?? null,
        s1Raw?.painScore24h ?? null,
        s1Raw?.painScore48h ?? null,
        s2Raw?.painScore0h ?? null,
        s2Raw?.painScore1h ?? null,
        s2Raw?.painScore24h ?? null,
        s2Raw?.painScore48h ?? null,
      ];
      const validScores = scores.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
      const maxScore = validScores.length > 0 ? Math.max(...validScores) : null;
      const risk = maxScore !== null ? (maxScore > 0 ? 1 : 0) : null;

      const vals = [...scores, maxScore, risk];
      vals.forEach((v, i) => cols[i].push(v));

      const idCells = includeName
        ? [p.researchCode, p.fullName || '', idx + 1, groupName]
        : [p.researchCode, idx + 1, groupName];
      pushRow([...idCells, ...vals]);
    });

    const riskValues = cols[9].filter((v): v is number => v !== null);
    const riskPct = riskValues.length > 0 ? `${Math.round((riskValues.reduce((a, b) => a + b, 0) / riskValues.length) * 1000) / 10}%` : '';

    const meanLabel = [...Array(idPadLen - 1).fill(''), 'Média'];
    const sdLabel = [...Array(idPadLen - 1).fill(''), 'DP'];
    pushRow([...meanLabel, ...cols.slice(0, 9).map(calcMean), riskPct ? `Risco: ${riskPct}` : '']);
    pushRow([...sdLabel, ...cols.slice(0, 9).map(calcSD), '']);
    pushRow([]);
  }

  // ==========================================================================
  // SEÇÃO 5: IG VAS (IRRITAÇÃO GENGIVAL - EVA / GRAU CLÍNICO)
  // ==========================================================================
  pushRow(['=== SEÇÃO 5: IG VAS (IRRITAÇÃO GENGIVAL - ESCALA / GRAU CLÍNICO) ===']);

  for (const [groupName, groupParticipants] of sortedGroups) {
    pushRow([`GRUPO: ${groupName}`]);
    pushRow([
      ...idHeaders,
      'S1_IG_Grau', 'S1_IG_Escore',
      'S2_IG_Grau', 'S2_IG_Escore',
      'MAIOR ESCORE', 'Risco (0=Não / 1=Sim)',
    ]);

    const numCols: Array<Array<number | null>> = Array.from({ length: 4 }, () => []);

    groupParticipants.forEach((p, idx) => {
      const { s1Raw, s2Raw } = extractTimepointSessions(p);
      const s1Text = s1Raw?.gingivalIrritation || '';
      const s2Text = s2Raw?.gingivalIrritation || '';
      const s1Num = getNumericGingivalScore(s1Text);
      const s2Num = getNumericGingivalScore(s2Text);

      const valid = [s1Num, s2Num].filter((v): v is number => v !== null);
      const maxScore = valid.length > 0 ? Math.max(...valid) : null;
      const risk = maxScore !== null ? (maxScore > 0 ? 1 : 0) : null;

      numCols[0].push(s1Num);
      numCols[1].push(s2Num);
      numCols[2].push(maxScore);
      numCols[3].push(risk);

      const idCells = includeName
        ? [p.researchCode, p.fullName || '', idx + 1, groupName]
        : [p.researchCode, idx + 1, groupName];
      pushRow([...idCells, s1Text, s1Num, s2Text, s2Num, maxScore, risk]);
    });

    const riskValues = numCols[3].filter((v): v is number => v !== null);
    const riskPct = riskValues.length > 0 ? `${Math.round((riskValues.reduce((a, b) => a + b, 0) / riskValues.length) * 1000) / 10}%` : '';

    const meanLabel = [...Array(idPadLen - 1).fill(''), 'Média'];
    const sdLabel = [...Array(idPadLen - 1).fill(''), 'DP'];
    pushRow([...meanLabel, '', calcMean(numCols[0]), '', calcMean(numCols[1]), calcMean(numCols[2]), riskPct ? `Risco: ${riskPct}` : '']);
    pushRow([...sdLabel, '', calcSD(numCols[0]), '', calcSD(numCols[1]), calcSD(numCols[2]), '']);
    pushRow([]);
  }

  // ==========================================================================
  // SEÇÃO 6: EEO (ESCALA ESTÉTICA OROFACIAL / OES - 8 QUESTÕES)
  // ==========================================================================
  pushRow(['=== SEÇÃO 6: EEO / OES (ESCALA ESTÉTICA OROFACIAL - 8 ITENS: INICIAL, FINAL E Δ) ===']);

  for (const [groupName, groupParticipants] of sortedGroups) {
    pushRow([`GRUPO: ${groupName}`]);
    const eeoHeaders: string[] = [...idHeaders];
    for (let q = 1; q <= 8; q++) {
      eeoHeaders.push(`Q${q}_Inicial`, `Q${q}_Final`, `Q${q}_Δ`);
    }
    eeoHeaders.push('Total_Inicial', 'Total_Final', 'Total_Δ');
    pushRow(eeoHeaders);

    const cols: Array<Array<number | null>> = Array.from({ length: 27 }, () => []);

    groupParticipants.forEach((p, idx) => {
      const { inicial, final } = extractEEOScores(p, forms);
      const vals: Array<number | null> = [];
      let sumInit = 0;
      let countInit = 0;
      let sumFinal = 0;
      let countFinal = 0;

      for (let q = 0; q < 8; q++) {
        const vi = inicial[q];
        const vf = final[q];
        const vd = vi !== null && vf !== null ? vf - vi : null;
        vals.push(vi, vf, vd);
        if (vi !== null) {
          sumInit += vi;
          countInit++;
        }
        if (vf !== null) {
          sumFinal += vf;
          countFinal++;
        }
      }

      const totInit = countInit > 0 ? sumInit : null;
      const totFinal = countFinal > 0 ? sumFinal : null;
      const totDelta = totInit !== null && totFinal !== null ? totFinal - totInit : null;
      vals.push(totInit, totFinal, totDelta);

      vals.forEach((v, i) => cols[i].push(v));

      const idCells = includeName
        ? [p.researchCode, p.fullName || '', idx + 1, groupName]
        : [p.researchCode, idx + 1, groupName];
      pushRow([...idCells, ...vals]);
    });

    const meanLabel = [...Array(idPadLen - 1).fill(''), 'Média'];
    const sdLabel = [...Array(idPadLen - 1).fill(''), 'DP'];
    pushRow([...meanLabel, ...cols.map(calcMean)]);
    pushRow([...sdLabel, ...cols.map(calcSD)]);
    pushRow([]);
  }

  return '\uFEFF' + lines.join('\r\n');
}
