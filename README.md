# 🍺 Taverneiro

Guardião do Painel de Missões: bot de gerenciamento de campanhas de RPG no Discord, em JavaScript, Node.js 22.12+ e discord.js 14. Não utiliza IA.

## Instalação

1. Acesse https://discord.com/developers/applications e selecione Taverneiro. Em Bot, ative **Server Members Intent**.
2. Em Instalação, habilite Guild Install com os escopos `bot` e `applications.commands`. Selecione Manage Roles, Manage Channels, View Channels, Send Messages, Read Message History, Embed Links, Attach Files, Connect e Speak. Não precisa conceder Administrator. Convide o bot e mantenha seu cargo acima dos cargos de campanha.
3. Ative o modo desenvolvedor no Discord e copie o ID do servidor e do canal painel-de-missões.
4. Clone o repositório pelo GitHub Desktop, abra o terminal na pasta e execute `npm install`. Copie `.env.example` para `.env` (PowerShell: `Copy-Item .env.example .env`). Preencha DISCORD_TOKEN, GUILD_ID e, opcionalmente, CAMPAIGN_CHANNEL_ID.
5. Execute `npm test` e `npm start`. O comando será registrado no servidor configurado.

**Nunca compartilhe o token nem envie o arquivo .env ao GitHub.**

## Comandos (versão 2.0)

| Comando | Campos | Permissão |
|---|---|---|
| /campanha publicar | titulo, descricao, vagas, mestre, banner (opcional), sistema (opcional), data (opcional), aviso (opcional) | Administrador |
| /campanha sessao | id, data, aviso (opcional) | Mestre responsável ou administrador |
| /campanha atualizar | id | Mestre responsável ou administrador |
| /campanha remover | id, jogador | Mestre responsável ou administrador |
| /campanha inscricoes | id, abertas (true/false) | Mestre responsável ou administrador |

- **publicar:** cria cargo, categoria, canais privados e banner. Escolha o mestre como usuário do Discord. Até 30 jogadores.
- **sessao:** agenda ou reagenda a próxima sessão.
- **atualizar:** sincroniza vagas e nomes com os cargos reais.
- **remover:** retira um jogador aprovado da campanha, remove o cargo exclusivo, libera uma vaga, atualiza o banner e tenta notificar o jogador por DM. Funciona mesmo com inscrições fechadas, sem reabri-las. Não expulsa do servidor, não remove o mestre e não bloqueia futuras solicitações. Para pedidos pendentes, use Recusar no canal de revisão.
- **inscricoes:** abre/fecha inscrições; também disponível por botão no banner. Fechar bloqueia novos pedidos e aprovações, mas preserva pedidos pendentes e jogadores.
- O ID aparece no rodapé do banner.
- Data: DD/MM/AAAA HH:mm, horário de Recife (UTC−03:00). Aviso em minutos (padrão: 60, de 1 a 10080).
- **Banner personalizado:** selecione o campo opcional banner e faça upload de um PNG, JPG, GIF ou WEBP diretamente no Discord. Não precisa de link externo.

## Botões e fluxo

- Solicitar vaga: resposta privada ao jogador, pedido enviado ao canal inscrições-pendentes.
- Aprovar / Recusar: mestre ou administrador decide. A capacidade é revalidada na aprovação; pendências não ocupam vagas.
- Sair / cancelar pedido: remove o cargo ou cancela o pedido.
- Abrir / fechar inscrições: exclusivo do mestre responsável ou administrador.

O bot tenta notificar o jogador por DM após a decisão. Se a DM falhar, avisa o mestre. O banner mostra os jogadores aprovados por menção sem disparar notificações. O mestre não ocupa vaga pelo fluxo normal.

## Canais automáticos

Categoria privada com avisos, chat-da-campanha, fichas, inscrições-pendentes (restrito ao mestre e administradores) e Sessão de RPG (voz). O cargo exclusivo libera acesso; administradores podem ver canais privados pelas regras do Discord.

## Lembretes e dados

O bot verifica lembretes a cada 30 segundos, menciona mestre e jogadores aprovados no canal avisos e exibe horários no fuso local de cada usuário. Uma próxima sessão por campanha. Preserve e faça backup de data/campaigns.json. Use apenas uma instância e disco persistente. Se o bot estiver desligado no início da sessão, o lembrete pode ser perdido; uma interrupção entre envio e gravação pode duplicar um aviso. Não há migração automática de banners da versão 1. Não atribua cargos manualmente além da capacidade.

## Testes

npm test verifica regras, concorrência, datas, lembretes e persistência. A integração real com Discord precisa ser validada em servidor de teste, incluindo aprovação da última vaga, permissões dos canais, reinício e lembretes.

## Identidade

**Descrição do bot:** 🍺 Bem-vindo à taverna, aventureiro! Sou o Taverneiro, guardião das missões e das histórias que ainda serão contadas. Aqui, mestres recrutam aventureiros, grupos são formados e novas jornadas começam. Escolha sua missão, reúna seus companheiros e prepare-se para escrever sua própria lenda.

**Canal:** 📜・painel-de-missões

**Descrição do canal:** 📜 O ponto de encontro dos aventureiros. Confira as campanhas disponíveis, escolha sua próxima jornada e solicite uma vaga ao mestre responsável.
