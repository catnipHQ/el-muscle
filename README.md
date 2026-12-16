# El Rise — Suba de nível na vida real

Aplicativo web progressivo (PWA) de musculação, corrida, hábitos e evolução corporal, com um **sistema de nível estilo RPG** (XP, ranks E→S, títulos, atributos FOR/AGI/VIT/DIS e missão diária), 100% em português do Brasil.

**Novidades do El Rise**

- **Treino** — siga a rotina gerada, escolha o **foco do dia** (peito + bíceps, costas + tríceps, pernas…) e o sistema monta o treino, ou comece do zero. Treinos montados podem ser salvos em **Meus treinos**.
- **Corrida** — corrida/caminhada com GPS no estilo dos apps de corrida: mapa do trajeto, distância, tempo, ritmo atual e médio, passos (acelerômetro ou estimativa), ganho de elevação e parciais por km. Mapa © OpenStreetMap.
- **Hábitos** — lista 100% personalizável: hábitos bons dão XP (água, sono, proteína…) e hábitos ruins tiram (refrigerante, fast food, álcool…). Bônus quando todos os bons do dia são cumpridos.
- **Dias que já passaram** — no calendário, toque em qualquer dia (ontem, por exemplo) para registrar ou corrigir o treino com séries, carga, repetições e duração, editar ou apagar o cardio. O resumo do treino também tem "Corrigir séries ou duração".

> Corrida no navegador: mantenha o app aberto durante a atividade (a tela fica acesa). Com a tela bloqueada, o navegador pausa o GPS e o sensor de passos. Para contar em segundo plano, use o [app Android](#app-android-segundo-plano).
Funciona offline, instala no celular direto do navegador e guarda **todos os dados apenas no aparelho** — sem conta, sem servidor, sem anúncios, sem rastreadores e sem nenhum custo.

> Este app não substitui avaliação médica ou de um profissional de educação física. Em caso de dor, lesão ou condição de saúde, procure orientação profissional.

---

## Sumário

- [Funcionalidades](#funcionalidades)
- [Como rodar no computador](#como-rodar-no-computador)
- [Testar no celular durante o desenvolvimento](#testar-no-celular-durante-o-desenvolvimento)
- [Instalar como aplicativo](#instalar-como-aplicativo)
- [Publicar gratuitamente](#publicar-gratuitamente)
- [Testes](#testes)
- [Modo demonstração](#modo-demonstração)
- [Privacidade e backups](#privacidade-e-backups)
- [Arquitetura](#arquitetura)
- [Como o gerador de treinos funciona](#como-o-gerador-de-treinos-funciona)
- [Mídia dos exercícios e licenças](#mídia-dos-exercícios-e-licenças)
- [Referências científicas](#referências-científicas)
- [Limitações conhecidas](#limitações-conhecidas)

---

## Funcionalidades

**Perfil e objetivos**
- Cadastro inicial em 7 passos: dados pessoais, experiência, objetivo principal e secundários, regiões prioritárias (com mapa muscular), local e equipamentos, dias e tempo disponíveis, divisão preferida, limitações e preferências de cardio. Tudo editável depois.
- 11 objetivos (perder gordura, gordura abdominal, ganhar massa, hipertrofia, definição, recomposição, força, resistência, condicionamento, manter peso, mobilidade). O app nunca promete perda de gordura localizada.

**Gerador de treinos (regras, sem IA externa)**
- Semana completa com musculação, cardio, recuperação ativa e descanso.
- Divisões: Full Body, Upper/Lower, PPL, Upper/Lower + PPL, ABC, ABCD, ABCDE, musculação + cardio e personalizada (do zero). Em "Automática", várias divisões são geradas e a melhor é escolhida pela validação.
- Considera objetivos, nível, dias, tempo por sessão, equipamentos, limitações, prioridades, favoritos, exercícios ocultos e histórico recente.
- **Validação automática** antes de apresentar o plano: volume por músculo (excesso e falta), músculos negligenciados, recuperação entre dias, redundância, equilíbrio empurrar/puxar e superiores/inferiores, equipamentos, limitações, complexidade x experiência, duração, excesso de cardio/HIIT e dias de descanso — com correções automáticas e explicação ("Por que esta rotina?") e gráfico de séries por músculo.
- Periodização: ciclos de 4–6 semanas, rampa de RIR, semana de deload (intermediário/avançado), novo ciclo que preserva os exercícios principais e varia acessórios, regeneração de um único dia.

**Calendário e edição**
- Semana de segunda a domingo com músculos, exercícios, séries, duração, cardio e intensidade.
- Mover, duplicar, trocar o tipo, limpar e regenerar dias; adicionar, substituir (com sugestões compatíveis), reordenar e editar exercícios (séries, repetições, RIR, descanso, notas).

**Biblioteca com 125 exercícios**
- Nome em português e inglês, músculos primários e secundários, equipamento, dificuldade, passo a passo, respiração, erros comuns, cuidados, contraindicações, alternativas e prescrição sugerida.
- Busca sem acento, filtros por região, músculo, equipamento, tipo, nível; favoritos; ocultar exercícios; mapa muscular interativo (frente/costas); exercícios personalizados.

**Treino ativo**
- Exercício atual com demonstração, séries com carga/repetições (botões grandes para uso com uma mão), valores do treino anterior, sugestão de progressão com botão **Aplicar** (nunca aplicada sem confirmação), esforço por série (Fácil/Boa/Difícil/Falha), cronômetro de descanso automático baseado no **relógio real** (+15/−15/pular, som, vibração e notificação), cronômetro para exercícios isométricos, alerta de recorde, adicionar/remover séries, trocar/pular/adicionar exercícios, observações, pausar/retomar, manter a tela ligada (Wake Lock), salvamento automático a cada alteração e retomada após fechar o app, resumo final.

**Cardio**
- Caminhada, esteira, esteira inclinada, corrida, bicicleta, elíptico, escada, pular corda, HIIT e baixa intensidade.
- Cronômetro contínuo ou intervalado (esforço/recuperação/rodadas) com sinais sonoros; registro manual com duração, velocidade, inclinação, distância e FC média; calorias sempre como **estimativa**; aviso de excesso de sessões intensas; gráfico semanal com a referência da OMS.

**Evolução**
- Peso, abdômen, cintura, peitoral, braço, antebraço, coxa, panturrilha, quadril e % de gordura; gráficos por mês/3 meses/ano com média móvel destacando a tendência.
- Fotos de progresso **somente locais**, comparação lado a lado.
- Força: 1RM estimado, carga máxima e volume por exercício, recordes, séries por músculo na semana (realizado x planejado), volume semanal.
- Consistência: calendário de atividades, sequência de semanas, treinos por semana; conquistas e níveis opcionais (descanso nunca é penalizado).
- Hábitos opcionais: água, sono, energia, dor muscular, prontidão, passos, alimentação simplificada — usados para sugerir uma versão mais leve do treino.

**Outros**
- Tema escuro (padrão), claro ou do sistema; animações discretas e respeito a "reduzir movimento".
- Navegação inferior no celular e barra lateral no computador, com "Prévia de celular".
- Exportação/importação de backup em JSON; download das imagens para uso offline; pedido de armazenamento persistente.

---

## Como rodar no computador

Pré-requisito: [Node.js](https://nodejs.org) 20 ou superior (gratuito).

```bash
npm install
npm run dev
```

Abra `http://localhost:5173`. Na tela inicial você pode criar seu perfil ou **explorar com dados de demonstração**.

Outros comandos:

| Comando | O que faz |
| --- | --- |
| `npm run build` | Verifica tipos e gera a versão de produção em `dist/` (com service worker) |
| `npm run preview` | Serve a versão de produção localmente (teste do modo offline/PWA) |
| `npm test` | Executa os testes automatizados |
| `npm run typecheck` | Apenas a verificação de tipos |
| `npm run icons` | Regenera os ícones PNG a partir de `public/logo.svg` |

> O service worker só é registrado na versão de produção (`npm run build` + `npm run preview`). Em `npm run dev` o app funciona normalmente, mas sem cache offline.

## Testar no celular durante o desenvolvimento

Com o computador e o celular na mesma rede Wi-Fi:

```bash
npm run dev:host      # ou: npm run build && npm run preview:host
```

O terminal mostra um endereço como `http://192.168.0.10:5173`; abra-o no navegador do celular.
Observação: navegadores só permitem instalar o PWA, usar o service worker e alguns recursos (Wake Lock, notificações) em **HTTPS** ou `localhost`. Para testar a instalação no celular, publique a versão de produção (veja abaixo) ou use um túnel HTTPS gratuito.

## Instalar como aplicativo

- **Android (Chrome):** menu ⋮ → "Instalar app" / "Adicionar à tela inicial". Ou use o botão em Perfil → Instalar no celular.
- **iPhone/iPad (Safari):** Compartilhar → "Adicionar à Tela de Início". (O iOS não permite vibração para apps web.)
- **Computador (Chrome/Edge):** ícone de instalação na barra de endereço.

Depois de instalado, o app abre em tela cheia e funciona offline.

### App Android (segundo plano)

Nenhum navegador deixa um app web rodar com a tela bloqueada. Por isso existe também um app Android nativo (pasta `android/`, feito com [Capacitor](https://capacitorjs.com)) que embala o mesmo código e acrescenta:

- **GPS em segundo plano:** durante a corrida/caminhada o Android mostra a notificação "atividade em andamento" e o trajeto continua sendo gravado com a tela bloqueada ou em outro app.
- **Contador de passos do celular** (`Sensor.TYPE_STEP_COUNTER`, plugin próprio em `android/app/src/main/java/app/elrise/StepCounterPlugin.java`): o hardware conta os passos mesmo com o app congelado, e o app soma a diferença ao voltar.

**Instalar:** o workflow `.github/workflows/android.yml` gera o APK a cada push na `main` e publica em *Releases → android* (`el-rise.apk`). Baixe no celular, abra e permita "instalar apps desta fonte". Na primeira corrida, permita localização, atividade física e notificações. O app Android tem dados separados do navegador: exporte o backup no navegador e importe no app.

**Compilar localmente** (precisa do Android Studio/JDK 21): `npm run build && npx cap sync android`, depois abra a pasta `android/` no Android Studio ou rode `cd android && ./gradlew assembleDebug`.

## Publicar gratuitamente

O resultado de `npm run build` é um site estático (pasta `dist/`). Opções gratuitas:

- **GitHub Pages:** o repositório já inclui `.github/workflows/deploy.yml`. Envie o código para um repositório no GitHub, vá em *Settings → Pages → Source: GitHub Actions* e faça push na branch `main`. O workflow roda os testes, gera o build com `BASE_PATH=/<nome-do-repositório>/` e publica.
- Manualmente em qualquer hospedagem estática: `BASE_PATH=/subpasta/ npm run build` se o app não ficar na raiz do domínio.

O roteamento usa `#/` (HashRouter), então não é preciso configurar redirecionamentos no servidor.

## Testes

```bash
npm test
```

Ferramentas: Vitest + jsdom + fake-indexeddb (todas gratuitas). Suítes:

- `src/engine/generator.test.ts` — gerador: matriz de 11 objetivos × 3 níveis × 3 a 7 dias sem problemas graves de validação, determinismo por semente, respeito a equipamentos (incluindo só peso corporal), limitações, recuperação entre dias, prioridades, foco abdominal, ordem dos exercícios, RIR/complexidade para iniciantes, divisões forçadas, regeneração de um dia, novo ciclo preservando principais e substituições.
- `src/engine/progression.test.ts` — progressão dupla, aumento de carga/repetições, redução por queda de desempenho, estagnação, periodização/deload, prontidão e recuperação.
- `src/services/services.test.ts` — integração com IndexedDB: plano → sessão → recordes, alerta de recorde durante o treino, pré-preenchimento sem progressão automática, tempo descontando pausas, backup (exportar → apagar → importar), validação de arquivos de backup, modo demonstração (carregar/limpar, sem sobrescrever perfil real).
- `src/data/exercises/library.test.ts` — integridade da biblioteca (≥ 100 exercícios, metadados completos, alternativas válidas). O teste que confere se cada imagem existe no índice do Free Exercise DB só roda com a variável `FEDB_INDEX` apontando para uma lista de IDs baixada do repositório (`exercises.json`); sem ela, é marcado como ignorado.

A interface foi testada manualmente no navegador (cadastro, geração do plano, treino ativo com descanso, propagação de cargas, sugestão aplicada, finalizar/descartar, resumo, cardio intervalado, evolução, fotos, perfil, tema claro, layout de celular 375 px e modo demonstração). Não há testes automatizados de ponta a ponta da interface.

## Modo demonstração

Na tela de boas-vindas, "Explorar com dados de demonstração" cria o perfil fictício **Atleta Demo** com 8 semanas de treinos, cardio, medidas, hábitos, recordes e duas fotos ilustrativas (silhuetas com o rótulo DEMO). Todos esses registros são marcados como demonstração e aparecem com a etiqueta "demo".

Em Perfil → Modo demonstração e testes:
- simular um treino completo;
- testar a geração de rotina;
- testar som, vibração e o cronômetro (5 s);
- apagar os dados de demonstração.

No computador, use "Prévia de celular" na barra lateral para ver o app em um quadro de 390 × 844.

## Privacidade e backups

- Nenhum dado sai do aparelho: não há conta, servidor, analytics, anúncios ou rastreadores. As únicas requisições externas são as imagens dos exercícios (CDN público, sem dados pessoais) e, se você adicionar, vídeos do YouTube (modo sem cookies) ou Vimeo.
- Os dados ficam no IndexedDB do navegador. **Limpar os dados do navegador, desinstalar o app ou usar aba anônima pode apagar tudo.** Faça backups em Perfil → Exportar backup (JSON; fotos opcionais) e use Importar para restaurar ou transferir para outro aparelho.
- O app pede "armazenamento persistente" ao navegador para reduzir o risco de limpeza automática.

## Arquitetura

```
src/
  app/            hooks (Dexie live queries), toasts
  components/     design system (ui.tsx), mapa muscular SVG, gráficos SVG, mídia, layout
  data/           tipos, músculos/equipamentos, 125 exercícios, cardio (METs), referências
  db/             modelos e banco Dexie (IndexedDB)
  engine/         gerador, validador, volume, progressão/periodização, recuperação (funções puras e testadas)
  services/       planos, sessões, histórico, backup, gamificação, demonstração
  features/       telas: onboarding, início, treinos/dia, biblioteca, treino ativo/resumo, cardio, evolução, hábitos, perfil
```

Stack: React 19, TypeScript, Vite, Tailwind CSS 4, Dexie (IndexedDB), React Router (hash), vite-plugin-pwa/Workbox, lucide-react. Todas as bibliotecas são gratuitas e de código aberto. Gráficos e mapa muscular são SVG próprios (sem bibliotecas pagas).

## Como o gerador de treinos funciona

1. **Alvos semanais por músculo** — séries-base pelo nível (≈10 iniciante, 13 intermediário, 15 avançado), ajustadas pelo tamanho do músculo, pelo objetivo e +30% para regiões prioritárias, com teto por nível. Músculos secundários contam como meia série.
2. **Divisões candidatas** — conforme dias e tempo disponíveis; os dias de treino são posicionados para minimizar o mesmo grupo muscular em dias consecutivos.
3. **Escolha dos exercícios** — por padrão de movimento, compatíveis com equipamentos e limitações, priorizando básicos nos principais, favoritos e variedade; exercícios mais complexos só para quem tem experiência.
4. **Distribuição das séries** — principais 3–5, acessórios 2–4, core 2–3; respeito ao máximo por sessão e por músculo/sessão.
5. **Prescrição** — faixa de repetições, RIR e descanso por objetivo e papel do exercício.
6. **Ajuste ao tempo** — o tempo estimado (séries × duração + descanso + aquecimento) é ajustado reduzindo primeiro cardio pós-treino, depois acessórios.
7. **Cardio** — meta semanal pelo objetivo (equivalente moderado), HIIT longe de treinos de pernas e limitado por nível/idade, cardio moderado nos dias livres, recuperação ativa.
8. **Validação e correção** — o plano passa pelo validador; problemas corrigíveis são ajustados automaticamente e a divisão com melhor pontuação é escolhida. O restante aparece como aviso explicado.

As sugestões de progressão (progressão dupla, ajuste por RIR, detecção de estagnação/queda) são apenas sugestões; a carga só muda quando você toca em **Aplicar**.

## Mídia dos exercícios e licenças

- **Imagens:** [Free Exercise DB](https://github.com/yuhonas/free-exercise-db) (yuhonas), licença **Unlicense (domínio público)**. São duas fotos por exercício (posição inicial e final), alternadas como uma animação simples. Servidas pelo CDN jsDelivr com fallback para raw.githubusercontent.com e guardadas em cache para uso offline.
- 105 dos 125 exercícios têm imagens. Alguns usam a imagem do movimento equivalente mais próximo (por exemplo, agachamento goblet com kettlebell). Os 20 sem imagem licenciada mostram o mapa muscular e uma mensagem — nenhuma URL foi inventada.
- **Vídeos:** não há vídeos embutidos. Em cada exercício você pode colar um link do YouTube ou Vimeo de sua escolha.
- **Ícones:** Lucide (ISC). **Fontes:** Inter e Barlow Condensed (SIL Open Font License 1.1), empacotadas localmente via Fontsource.
- **Logo e ícones do app:** criação original deste projeto.
- Código das bibliotecas: React, React Router, Dexie, Vite, Tailwind CSS, Workbox (MIT/Apache-2.0).

## Referências científicas

Usadas para embasar as regras do gerador e os textos do app (lista também disponível em Perfil → Referências). Os DOIs foram transcritos de fontes conhecidas; recomenda-se conferi-los pelo link.

1. American College of Sports Medicine. Progression models in resistance training for healthy adults. *Med Sci Sports Exerc.* 2009;41(3):687–708. doi:10.1249/MSS.0b013e3181915670
2. Garber CE et al. Quantity and quality of exercise for developing and maintaining cardiorespiratory, musculoskeletal, and neuromotor fitness in apparently healthy adults. *Med Sci Sports Exerc.* 2011;43(7):1334–1359. doi:10.1249/MSS.0b013e318213fefb
3. Bull FC et al. World Health Organization 2020 guidelines on physical activity and sedentary behaviour. *Br J Sports Med.* 2020;54(24):1451–1462. doi:10.1136/bjsports-2020-102955
4. Schoenfeld BJ, Ogborn D, Krieger JW. Dose-response relationship between weekly resistance training volume and increases in muscle mass. *J Sports Sci.* 2017;35(11):1073–1082. doi:10.1080/02640414.2016.1210197
5. Schoenfeld BJ, Ogborn D, Krieger JW. Effects of resistance training frequency on measures of muscle hypertrophy. *Sports Med.* 2016;46(11):1689–1697. doi:10.1007/s40279-016-0543-8
6. Schoenfeld BJ et al. Loading recommendations for muscle strength, hypertrophy, and local endurance: a re-examination of the repetition continuum. *Sports.* 2021;9(2):32. doi:10.3390/sports9020032
7. Refalo MC et al. Influence of resistance training proximity-to-failure on skeletal muscle hypertrophy. *Sports Med.* 2023;53(3):649–665. doi:10.1007/s40279-022-01784-y
8. Helms ER et al. Application of the repetitions in reserve-based rating of perceived exertion scale for resistance training. *Strength Cond J.* 2016;38(4):42–49. doi:10.1519/SSC.0000000000000218
9. Zourdos MC et al. Novel resistance training-specific RPE scale measuring repetitions in reserve. *J Strength Cond Res.* 2016;30(1):267–275. doi:10.1519/JSC.0000000000001049
10. Grgic J et al. Effects of rest interval duration in resistance training on measures of muscular strength. *Sports Med.* 2018;48(1):137–151. doi:10.1007/s40279-017-0788-x
11. Schoenfeld BJ et al. Longer interset rest periods enhance muscle strength and hypertrophy in resistance-trained men. *J Strength Cond Res.* 2016;30(7):1805–1812. doi:10.1519/JSC.0000000000001272
12. Schoenfeld BJ, Grgic J. Effects of range of motion on muscle development during resistance training interventions. *SAGE Open Med.* 2020;8:2050312120901559. doi:10.1177/2050312120901559
13. Wilson JM et al. Concurrent training: a meta-analysis examining interference of aerobic and resistance exercises. *J Strength Cond Res.* 2012;26(8):2293–2307. doi:10.1519/JSC.0b013e31823a3e2d
14. Vispute SS et al. The effect of abdominal exercise on abdominal fat. *J Strength Cond Res.* 2011;25(9):2559–2564. doi:10.1519/JSC.0b013e3181fb4a46
15. Ainsworth BE et al. 2011 Compendium of Physical Activities. *Med Sci Sports Exerc.* 2011;43(8):1575–1581. doi:10.1249/MSS.0b013e31821ece12
16. Haff GG, Triplett NT (eds.). *Essentials of Strength Training and Conditioning*, 4ª ed. NSCA / Human Kinetics, 2016.

Calorias: fórmula do ACSM (kcal/min = MET × 3,5 × peso / 200) com METs do Compêndio (ref. 15) — sempre exibidas como estimativa.

## Limitações conhecidas

- **Demonstrações:** as imagens são duas fotos (início/fim), não vídeos; 20 exercícios não têm imagem licenciada e mostram o mapa muscular.
- **Estimativas:** calorias, 1RM, recuperação muscular e prontidão são aproximações a partir de fórmulas e dos dados registrados, não medições.
- **iPhone:** sem vibração para apps web; sons dependem do volume e o cronômetro em segundo plano pode não tocar enquanto a tela estiver bloqueada (o tempo continua correto ao voltar, pois é calculado pelo relógio).
- **Notificações** de fim de descanso dependem de permissão e suporte do navegador.
- **Wake Lock** (tela ligada) só funciona em navegadores compatíveis e em HTTPS.
- **Segundo plano:** no navegador (PWA) o GPS e os passos param quando o app sai da tela; só o app Android conta em segundo plano. Não há app nativo para iPhone (exigiria Mac e conta de desenvolvedor Apple).
- **Sincronização:** não existe sincronização entre aparelhos — use o backup JSON para transferir.
- O gerador segue regras gerais baseadas em evidências; ele não substitui a individualização feita por um profissional.
