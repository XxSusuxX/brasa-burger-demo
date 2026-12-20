# Brasa Burger — Sistema de Cardápio Online (demonstração)

Sistema demonstrativo completo de cardápio online para uma hamburgueria
fictícia, criado por **Gabriel Suenaga** para portfólio. Não é uma vitrine
com botão de WhatsApp: é a operação inteira da loja — pedido, estoque,
cupom, entrega por bairro, acompanhamento e painel do lojista.

## O que tem

**Loja (cliente)**
- Status aberto/fechado por horário, com chave manual no painel
- Busca, categorias e destaques; detalhe do produto com adicionais,
  ponto da carne e observação
- Estoque real: item esgotado não entra no pedido e a quantidade é
  limitada ao saldo disponível
- Carrinho com cupom validado (validade, pedido mínimo, limite de usos),
  entrega por zona/bairro com taxa e pedido mínimo próprios, retirada
- Pix, cartão e dinheiro com troco; pedido salvo com código e
  acompanhamento por código + telefone; envio opcional pelo WhatsApp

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

Sem backend externo: **todo o estado vive no `localStorage` do navegador**
de cada visitante, com seed realista (produtos, zonas, cupons e pedidos de
exemplo marcados como demo) e botão **"Restaurar dados da demonstração"**
no painel. Cada visitante tem sua própria sandbox — ninguém vandaliza a
demo de outro, nenhum dado real é coletado e não há custo de servidor.

Isso é uma decisão de demonstração, não a arquitetura de produção.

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
   ambiente obrigatórias.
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
  produção, pois expõe pedidos e dados de clientes.
- **Pagamentos**: Pix com confirmação automática via gateway e webhook;
  cartão online se o cliente quiser sair do "pagar na entrega".
- **Notificações**: WhatsApp oficial (API) para confirmação e mudança de
  status, em vez do link `wa.me`.
- **Operação**: domínio próprio, backups, logs e rotina de reset apenas
  no ambiente de demonstração.

## Stack

Next.js (App Router) · TypeScript · Tailwind CSS · estado local tipado
com seed versionado (`src/lib/seed.ts`).

> Empresa, pessoas, preços e pedidos são fictícios. Sem depoimentos,
> avaliações ou números inventados como prova social.
