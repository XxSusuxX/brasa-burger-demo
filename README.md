# Brasa Burger — Sistema de Cardápio Online (demonstração)

Sistema demonstrativo completo de cardápio online para uma hamburgueria
fictícia, criado por **Gabriel Suenaga** para portfólio. Não é uma vitrine
com botão de WhatsApp: é a operação inteira da loja — pedido, estoque,
cupom, entrega por bairro, acompanhamento e painel do lojista.

## O que tem

**Loja (cliente) — padrão de app de delivery**
- Navegação de aplicativo: barra inferior flutuante no celular
  (Início, Cardápio, Pedidos, Conta) e menu equivalente no topo no
  desktop, com carrinho sempre acessível e badge de itens
- Início com saudação/localização, busca em destaque, chips de
  categoria com ícone, oferta do dia, favoritos e grade de cards
  (imagem, coração de favorito, kcal, tempo de preparo e preço)
- Detalhe do produto em tela cheia no celular: imagem grande,
  descrição, personalizar (adicionais, ponto, observação), quantidade
  e botão fixo "Adicionar • R$ X"
- Status aberto/fechado por horário, com chave manual no painel
- Estoque real: item esgotado não entra no pedido e a quantidade é
  limitada ao saldo disponível
- Carrinho com cupom validado (validade, pedido mínimo, limite de usos),
  entrega por zona/bairro com taxa e pedido mínimo próprios, retirada
- Pix, cartão e dinheiro com troco; pedido salvo com código e
  acompanhamento por código + telefone; envio opcional pelo WhatsApp

**Vender mais (padrão Goomer / Anota AI / Brendi / InstaDelivery)**
- Oferta do dia com contagem regressiva e preço riscado; selos
  "Mais vendido", "Novo" e "Veggie" nos cards
- "Complete seu pedido" no carrinho (bebidas, acompanhamentos e
  sobremesa em 1 toque); repetir pedido em 1 toque pelo histórico da
  conta (aba Pedidos)
- Fidelidade: cashback (%) ou pontos por real, saldo por telefone,
  ganho na entrega e uso como desconto no checkout
- Agendamento de pedido dentro do horário de funcionamento
- Modo mesa por QR Code (`?mesa=7`): sem taxa, pedido marcado com a mesa
- Carrinho que persiste ao voltar ("você deixou itens no carrinho") e
  lista de carrinhos abandonados com recuperação pelo WhatsApp
- Avaliação com estrelas após a entrega, média no painel

**Conta do cliente e login com Google (1 toque)**
- Botão "Entrar com Google" na home, na aba Conta e no checkout (sem
  bloquear a compra como visitante). Com um **Client ID configurado**
  (Configurações do painel ou `NEXT_PUBLIC_GOOGLE_CLIENT_ID`), o login
  é real, via Google Identity Services oficial, lendo nome/e-mail/foto
  do token. Sem Client ID — caso desta demo pública — o botão abre um
  **seletor de conta demonstrativo rotulado**, com contas fictícias e
  opção de criar conta com nome/e-mail/telefone; nunca finge ser o
  Google real
- Conta salva: nome, e-mail, foto/avatar, telefone, **endereços com
  CRUD** (apelido Casa/Trabalho, rua/número/bairro/complemento/
  referência, zona e endereço padrão), favoritos, saldo de cashback e
  histórico de pedidos
- Checkout pré-preenchido para quem está logado: nome/telefone
  automáticos e escolha entre endereços salvos, sem redigitar; dá para
  salvar um endereço novo na conta durante o pedido. Visitante pede
  digitando os dados e pode salvar tudo criando a conta no checkout
- Pedidos feitos logado ficam no histórico da conta (sem guardar
  código); acompanhamento por código + telefone continua para visitante
- **Detector de conta + cadastro de novo usuário**: ao logar ou abrir a
  loja já logado, o sistema verifica se a conta está completa (nome,
  telefone válido, endereço salvo, um canal confirmado e aceite de
  termos/LGPD). Conta completa entra direto; nova/incompleta abre a
  tela **"Complete seu cadastro"** — nome/e-mail/foto do Google já
  preenchidos (e-mail travado), atributos `autocomplete` do navegador,
  máscaras de telefone/CEP e **busca de endereço pelo CEP (ViaCEP)**
  preenchendo rua, bairro, cidade e UF. Dá para "continuar depois" e
  navegar, mas finalizar pedido logado exige o cadastro completo;
  visitante sem conta continua podendo pedir
- **Confirmação obrigatória de e-mail OU telefone**: quem entra pelo
  Google com `email_verified` já tem o e-mail confirmado (selo
  "E-mail confirmado pelo Google"). Cadastro manual confirma por código
  de 6 dígitos (validade de 5 min, até 5 tentativas, reenvio com
  espera de 30 s). Como a demo não tem provedor de e-mail/SMS, o código
  aparece na própria tela, **rotulado como demonstração** — nunca finge
  envio real

**Marketing e rastreamento (Meta Ads)**
- Aba **Marketing** no painel: Meta Pixel ID, Google Tag Manager e GA4
  com ligar/desligar e validação. Sem ID válido, nenhum script externo
  carrega; com ID, o script oficial é injetado e o funil dispara
  `PageView`, `ViewContent`, `AddToCart`, `InitiateCheckout`,
  `Purchase` (valor em BRL) e `Contact` (clique no WhatsApp)
- Painel "Eventos disparados" para testar sem abrir o Gerenciador de
  Eventos, funil de conversão visual e gerador de link de campanha
  com UTM pronto para colar no anúncio
- UTM (`utm_source/medium/campaign`) e `fbclid` capturados da URL,
  anexados ao pedido como origem (Meta Ads, Instagram, Google, direto)
  e reportados em pedidos/receita por origem

**Operação (padrão Consumer / MenuAqui / Hubt)**
- **KDS Cozinha**: fila em cards grandes, timer com cor de urgência,
  alerta visual e sonoro opcional para pedido novo
- **PDV balcão/telefone/mesa** lançando no mesmo fluxo e estoque
- Entregadores com atribuição ao pedido, nome no acompanhamento do
  cliente e relatório de entregas/taxas
- Comanda para impressão em cupom térmico, aceite automático
- Ficha técnica/CMV: custo por produto, margem, alerta de margem baixa
- Caixa do turno: abertura, sangria/suprimento, fechamento conferindo
  por forma de pagamento
- Canal de origem do pedido (cardápio, WhatsApp, iFood, balcão,
  telefone, mesa) com filtro e relatório

**Área do lojista (admin)**
- Dashboard com vendas do dia, ticket médio, alertas de estoque,
  mais vendidos e gráfico de 7 dias
- Pedidos com fluxo de status; cancelar devolve os itens ao estoque
- CRUD de produtos, categorias e adicionais
- Estoque com entrada/saída/ajuste, histórico de movimentações e
  alerta de estoque mínimo
- Cupons, zonas de entrega, clientes derivados dos pedidos
- Relatórios por período/pagamento/categoria/produto com exportação CSV
- Configurações: loja, WhatsApp, Pix, horários, abrir/fechar, pagamentos

## Arquitetura desta demo pública

O **cardápio vem do Supabase existente** (ver seção própria abaixo):
categorias e produtos reais substituem os do seed ao abrir a loja.
O restante do estado (pedidos, contas, configurações, caixa…) ainda vive
no `localStorage` do navegador de cada visitante, com seed realista
(zonas, cupons e pedidos de exemplo marcados como demo) e botão
**"Restaurar dados da demonstração"** no painel. Sem rede ou com o banco
indisponível, a loja volta ao seed local sem quebrar.

Isso é uma decisão de demonstração, não a arquitetura de produção.

## Supabase (banco existente, reaproveitado)

A loja lê — **somente leitura, nesta fase** — as tabelas `categories` e
`products` que já existiam no projeto Supabase do Gabriel
(`lkkdfxiedmgfztmlmpsn.supabase.co`, com Risoles Caseiro, Batata Frita
etc.). Nada foi apagado nem renomeado no banco.

Como funciona (`src/lib/supabase.ts`, REST com `fetch`, sem SDK):

- Ao carregar, busca categorias ativas ordenadas por `position` e
  produtos com `is_active = true`, e substitui categorias/produtos do
  estado local por esses dados reais.
- Mapeamento: preço da loja = `price_medium`; `price_large` maior vira
  o adicional gerado **"Tamanho grande"** com a diferença de preço;
  `image_url` nula usa imagem de reserva conforme a categoria; sem
  coluna de estoque, usa 50 para não travar a venda; os 4 primeiros
  produtos nascem como destaque.
- Falha de rede/banco vazio → a loja segue com o seed local.
- **O admin ainda edita localmente** (localStorage): editar produto no
  painel não grava no banco e a edição é sobrescrita na próxima
  abertura pelos dados do Supabase.

Conexão: URL e **publishable key** ficam como padrão no código — a
publishable key é pública por design, quem protege os dados é o RLS no
banco. Para apontar para outro projeto, defina no ambiente (Vercel ou
`.env.local`) e faça novo deploy:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://seu-projeto.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

A **service_role/secret key nunca** vai para o navegador, para o código
nem para o chat — se um dia for necessária, só em variável de ambiente
de servidor.

### Próximos passos para escrita real

1. Rodar **`supabase/adaptacao.sql`** no SQL Editor do projeto. É
   aditivo e seguro: adiciona colunas opcionais em `products`
   (estoque, custo, promo, badges, destaque, kcal, tempo de preparo),
   cria `profiles`, `addresses`, `coupons`, `delivery_zones` e
   `store_settings`, liga RLS (leitura pública do cardápio/config,
   cliente só os próprios dados, admin via `profiles.role = 'admin'`)
   e coloca `orders` no Realtime. **Não rode o antigo
   `supabase/schema.sql`** — ele conflita com as tabelas existentes.
2. Ativar **Supabase Auth com Google** no painel do Supabase
   (Authentication → Providers → Google, com o Client ID/secret do
   Google Cloud colados lá dentro) e promover a conta do lojista a
   admin (instrução no fim do `adaptacao.sql`).
3. Com login admin, ligar a **escrita**: admin gravando
   produtos/categorias/configurações no banco, pedidos caindo em
   `orders` (conferir antes as colunas atuais dela) e painel/KDS
   recebendo em tempo real.

## Rodando localmente

```bash
npm install
npm run dev
# abra http://localhost:3000
```

Build de produção:

```bash
npm run build
npm start
```

## Publicando na Vercel

1. Suba esta pasta para um repositório GitHub próprio
   (ex.: `brasa-burger-demo`).
2. Na Vercel, **Add New → Project** e importe o repositório.
   O preset Next.js é detectado automaticamente; não há variáveis de
   ambiente obrigatórias (a conexão Supabase tem padrão no código;
   `NEXT_PUBLIC_SUPABASE_URL`/`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   só servem para sobrescrever o projeto — ver seção Supabase).
3. Deploy. O nome do projeto define o domínio `*.vercel.app`
   (confirme a disponibilidade na criação).
4. No portfólio, aponte o botão "Ver demonstração" para esse domínio e
   troque o WhatsApp demonstrativo (`5544999999999`, em
   Configurações → WhatsApp da loja) pelo número comercial, para o
   visitante que testar o fluxo cair no seu atendimento.

## Caminho de produção (cliente real)

Para virar sistema de uma loja de verdade, a troca é de camada de dados,
não de telas:

- **Banco e API**: Supabase (Postgres) com as tabelas equivalentes ao
  modelo em `src/lib/types.ts` (produtos, categorias, adicionais, cupons,
  zonas, pedidos, itens, movimentações, configurações), validação de
  estoque/cupom/total **no servidor** e baixa de estoque transacional.
- **Autenticação**: login do lojista com Supabase Auth e autorização no
  servidor (RLS) — o admin aberto desta demo **não** pode ir para
  produção, pois expõe pedidos e dados de clientes. O login do cliente
  com Google também muda de camada: o ID token é **validado no
  servidor** (assinatura, `aud` = Client ID, emissor `accounts.google.com`,
  expiração) e a sessão nasce no backend — ler o payload no navegador,
  como a demo faz, não é prova de identidade. Endereços, favoritos e
  histórico passam a viver no banco, ligados ao usuário.
- **Confirmação de e-mail/telefone (OTP)**: em produção o código de
  confirmação é gerado e conferido **no servidor** (guardado com hash,
  expiração curta e limite de tentativas/reenvio) e enviado por um
  **provedor de e-mail transacional** (ex.: Resend, SES) e/ou
  **WhatsApp/SMS OTP** (ex.: WhatsApp Cloud API, Twilio). O código nunca
  aparece na tela — na demo ele é exibido, rotulado, só para demonstrar
  o fluxo sem provedor configurado.
- **Pagamentos**: Pix com confirmação automática via gateway e webhook;
  cartão online se o cliente quiser sair do "pagar na entrega".
- **Notificações**: WhatsApp oficial (API) para confirmação e mudança de
  status, em vez do link `wa.me`.
- **Rastreamento server-side**: a **API de Conversões da Meta** é o passo
  seguinte ao Pixel do navegador — ela envia o `Purchase` pelo servidor
  (mais confiável com bloqueadores/iOS) e exige um **token guardado no
  servidor**, nunca no navegador. Por isso esta demo não coleta token:
  ela demonstra o Pixel e o funil; em produção, o token vive em variável
  de ambiente do backend e o evento sai da API junto da confirmação do
  pedido, com o mesmo `event_id` do navegador para deduplicar.
- **iFood e marketplaces**: integração oficial via API do iFood (pedidos
  caindo no mesmo painel/KDS, cardápio sincronizado) — na demo, pedidos
  de outros canais são lançados pelo PDV para a operação enxergar tudo
  junto, sem fingir integração que não existe.
- **Operação**: domínio próprio, backups, logs e rotina de reset apenas
  no ambiente de demonstração.

## Stack

Next.js (App Router) · TypeScript · Tailwind CSS · estado local tipado
com seed versionado (`src/lib/seed.ts`).

## Como ligar o Meta Pixel (para anunciar)

1. No **Gerenciador de Eventos** da Meta, abra sua fonte de dados
   (pixel) e copie o **ID do pixel** (só números).
2. No painel da loja, aba **Marketing**, cole o ID, ligue a chave e salve.
3. Navegue pela loja e faça um pedido de teste: os eventos aparecem no
   painel "Eventos disparados" e, com o ID real, também no Gerenciador
   de Eventos — aí o Gerenciador de Anúncios consegue otimizar para
   compra e montar públicos de quem viu o cardápio e não comprou.
4. Para saber de qual anúncio veio cada pedido, gere o link na aba
   Marketing (com UTM) e cole esse link no anúncio.

## Como ativar o login real com Google

1. Em [console.cloud.google.com](https://console.cloud.google.com), crie
   (ou abra) um projeto e configure a **tela de consentimento OAuth**
   (nome da loja, e-mail de suporte, escopos básicos de perfil/e-mail).
2. Em **APIs e serviços → Credenciais → Criar credenciais → ID do
   cliente OAuth**, tipo **Aplicativo da Web**.
3. Em **Origens JavaScript autorizadas**, adicione o domínio da loja
   (ex.: `https://sualoja.com.br`; para testar, `http://localhost:3000`).
4. Copie o **Client ID** (termina em `.apps.googleusercontent.com`) e
   cole em **Configurações → Login com Google — Client ID** no painel,
   ou defina `NEXT_PUBLIC_GOOGLE_CLIENT_ID` na hospedagem e faça um
   novo deploy.
5. Abra a loja e toque em **Entrar com Google**: o botão oficial do
   Google aparece e o login passa a ser real. Sem Client ID, a loja
   volta automaticamente ao seletor demonstrativo rotulado.

> Empresa, pessoas, preços e pedidos são fictícios. Sem depoimentos,
> avaliações ou números inventados como prova social. A base do funil
> exibida na aba Marketing é demonstrativa e rotulada como tal.
