/**
 * Referências usadas para embasar as regras do gerador e os textos do app.
 * Apenas publicações reais e amplamente citadas; os DOIs permitem conferir a fonte original.
 */
export interface Reference {
  id: string
  citation: string
  doi?: string
  url?: string
  usedFor: string
}

export const REFERENCES: Reference[] = [
  {
    id: 'acsm2009',
    citation: 'American College of Sports Medicine. Progression models in resistance training for healthy adults. Med Sci Sports Exerc. 2009;41(3):687–708.',
    doi: '10.1249/MSS.0b013e3181915670',
    usedFor: 'Faixas de repetições, descanso, frequência e progressão por nível de experiência.',
  },
  {
    id: 'garber2011',
    citation: 'Garber CE et al. Quantity and quality of exercise for developing and maintaining cardiorespiratory, musculoskeletal, and neuromotor fitness in apparently healthy adults. Med Sci Sports Exerc. 2011;43(7):1334–1359.',
    doi: '10.1249/MSS.0b013e318213fefb',
    usedFor: 'Recomendações gerais de cardio, força e flexibilidade.',
  },
  {
    id: 'who2020',
    citation: 'Bull FC et al. World Health Organization 2020 guidelines on physical activity and sedentary behaviour. Br J Sports Med. 2020;54(24):1451–1462.',
    doi: '10.1136/bjsports-2020-102955',
    usedFor: 'Meta semanal de 150–300 min de atividade moderada (ou 75–150 min vigorosa) e força 2×/semana.',
  },
  {
    id: 'schoenfeld2017',
    citation: 'Schoenfeld BJ, Ogborn D, Krieger JW. Dose-response relationship between weekly resistance training volume and increases in muscle mass: a systematic review and meta-analysis. J Sports Sci. 2017;35(11):1073–1082.',
    doi: '10.1080/02640414.2016.1210197',
    usedFor: 'Volume semanal por grupo muscular (séries por semana).',
  },
  {
    id: 'schoenfeld2016freq',
    citation: 'Schoenfeld BJ, Ogborn D, Krieger JW. Effects of resistance training frequency on measures of muscle hypertrophy: a systematic review and meta-analysis. Sports Med. 2016;46(11):1689–1697.',
    doi: '10.1007/s40279-016-0543-8',
    usedFor: 'Preferência por treinar cada músculo pelo menos 2× por semana.',
  },
  {
    id: 'schoenfeld2021',
    citation: 'Schoenfeld BJ, Grgic J, Van Every DW, Plotkin DL. Loading recommendations for muscle strength, hypertrophy, and local endurance: a re-examination of the repetition continuum. Sports. 2021;9(2):32.',
    doi: '10.3390/sports9020032',
    usedFor: 'Faixas de repetições por objetivo (força, hipertrofia, resistência).',
  },
  {
    id: 'refalo2023',
    citation: 'Refalo MC et al. Influence of resistance training proximity-to-failure on skeletal muscle hypertrophy: a systematic review with meta-analysis. Sports Med. 2023;53(3):649–665.',
    doi: '10.1007/s40279-022-01784-y',
    usedFor: 'Treinar perto da falha (RIR baixo) sem necessidade de chegar à falha em todas as séries.',
  },
  {
    id: 'helms2016',
    citation: 'Helms ER et al. Application of the repetitions in reserve-based rating of perceived exertion scale for resistance training. Strength Cond J. 2016;38(4):42–49.',
    doi: '10.1519/SSC.0000000000000218',
    usedFor: 'Escala RIR/RPE explicada no app.',
  },
  {
    id: 'zourdos2016',
    citation: 'Zourdos MC et al. Novel resistance training-specific rating of perceived exertion scale measuring repetitions in reserve. J Strength Cond Res. 2016;30(1):267–275.',
    doi: '10.1519/JSC.0000000000001049',
    usedFor: 'Validação da escala de RPE baseada em repetições em reserva.',
  },
  {
    id: 'grgic2018',
    citation: 'Grgic J et al. Effects of rest interval duration in resistance training on measures of muscular strength: a systematic review. Sports Med. 2018;48(1):137–151.',
    doi: '10.1007/s40279-017-0788-x',
    usedFor: 'Descansos mais longos em exercícios multiarticulares pesados.',
  },
  {
    id: 'schoenfeld2016rest',
    citation: 'Schoenfeld BJ et al. Longer interset rest periods enhance muscle strength and hypertrophy in resistance-trained men. J Strength Cond Res. 2016;30(7):1805–1812.',
    doi: '10.1519/JSC.0000000000001272',
    usedFor: 'Descansos de 2–3 min nos exercícios principais.',
  },
  {
    id: 'schoenfeld2020rom',
    citation: 'Schoenfeld BJ, Grgic J. Effects of range of motion on muscle development during resistance training interventions: a systematic review. SAGE Open Med. 2020;8:2050312120901559.',
    doi: '10.1177/2050312120901559',
    usedFor: 'Orientação de usar amplitude completa de movimento.',
  },
  {
    id: 'wilson2012',
    citation: 'Wilson JM et al. Concurrent training: a meta-analysis examining interference of aerobic and resistance exercises. J Strength Cond Res. 2012;26(8):2293–2307.',
    doi: '10.1519/JSC.0b013e31823a3e2d',
    usedFor: 'Limitar cardio de alto impacto/intensidade e separá-lo dos treinos de pernas.',
  },
  {
    id: 'vispute2011',
    citation: 'Vispute SS et al. The effect of abdominal exercise on abdominal fat. J Strength Cond Res. 2011;25(9):2559–2564.',
    doi: '10.1519/JSC.0b013e3181fb4a46',
    usedFor: 'Exercícios abdominais isolados não reduzem a gordura abdominal localizada.',
  },
  {
    id: 'ainsworth2011',
    citation: 'Ainsworth BE et al. 2011 Compendium of Physical Activities: a second update of codes and MET values. Med Sci Sports Exerc. 2011;43(8):1575–1581.',
    doi: '10.1249/MSS.0b013e31821ece12',
    usedFor: 'Valores MET das estimativas de gasto calórico.',
  },
  {
    id: 'nsca2016',
    citation: 'Haff GG, Triplett NT (eds.). Essentials of Strength Training and Conditioning. 4th ed. National Strength and Conditioning Association. Human Kinetics; 2016.',
    usedFor: 'Periodização, ordem dos exercícios, deload e prescrição por nível.',
  },
]

export interface Credit {
  name: string
  license: string
  url: string
  usedFor: string
}

export const CREDITS: Credit[] = [
  { name: 'Free Exercise DB (yuhonas)', license: 'Unlicense (domínio público)', url: 'https://github.com/yuhonas/free-exercise-db', usedFor: 'Imagens dos exercícios (posição inicial e final).' },
  { name: 'Lucide Icons', license: 'ISC', url: 'https://lucide.dev', usedFor: 'Ícones da interface.' },
  { name: 'Inter', license: 'SIL Open Font License 1.1', url: 'https://rsms.me/inter/', usedFor: 'Fonte do texto.' },
  { name: 'Barlow Condensed', license: 'SIL Open Font License 1.1', url: 'https://github.com/jpt/barlow', usedFor: 'Fonte dos títulos.' },
  { name: 'React, React Router, Dexie.js, Vite, Tailwind CSS, Workbox', license: 'MIT / Apache-2.0', url: 'https://github.com', usedFor: 'Base técnica do aplicativo.' },
]
