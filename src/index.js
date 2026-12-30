import { ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, Client, EmbedBuilder, Events, GatewayIntentBits, MessageFlags, PermissionFlagsBits as P, SlashCommandBuilder } from 'discord.js';
import { randomUUID } from 'node:crypto';
import { createLock } from './rules.js';
import { openStore, parseSession, requestStatus, approvalStatus, reminderDue, playerIds } from './state.js';
const token=process.env.DISCORD_TOKEN?.trim(), guildId=process.env.GUILD_ID?.trim(), channelId=process.env.CAMPAIGN_CHANNEL_ID?.trim();
if(!token||!/^\d{17,20}$/.test(guildId??'')) throw Error('Configure DISCORD_TOKEN e GUILD_ID em .env');
const store=openStore(process.env.DATA_FILE || './data/campaigns.json');
const campaigns=store.data.campaigns, lock=createLock();
const client=new Client({intents:[GatewayIntentBits.Guilds,GatewayIntentBits.GuildMembers]});
const noPing={parse:[]};
const idOption=o=>o.setName('id').setDescription('ID da campanha (no rodapé do banner)').setRequired(true).setMaxLength(36);
const dateOption=o=>o.setName('data').setDescription('DD/MM/AAAA HH:mm — horário de Recife').setRequired(true);
const reminderOption=o=>o.setName('aviso').setDescription('Minutos antes da sessão (padrão: 60)').setMinValue(1).setMaxValue(10080);
const command=new SlashCommandBuilder().setName('campanha').setDescription('Gerenciar campanhas de RPG')
 .addSubcommand(s=>s.setName('publicar').setDescription('Criar campanha, cargo, canais e banner (admin)')
 .addStringOption(o=>o.setName('titulo').setDescription('Nome da campanha').setRequired(true).setMaxLength(80))
 .addStringOption(o=>o.setName('descricao').setDescription('Sinopse e informações').setRequired(true).setMaxLength(3000))
 .addIntegerOption(o=>o.setName('vagas').setDescription('Total de jogadores').setRequired(true).setMinValue(1).setMaxValue(30))
 .addUserOption(o=>o.setName('mestre').setDescription('Mestre responsável').setRequired(true))
 .addAttachmentOption(o=>o.setName('banner').setDescription('Imagem PNG, JPG, GIF ou WEBP'))
 .addStringOption(o=>o.setName('sistema').setDescription('Sistema de RPG').setMaxLength(100))
 .addStringOption(o=>o.setName('data').setDescription('DD/MM/AAAA HH:mm — horário de Recife'))
 .addIntegerOption(reminderOption))
 .addSubcommand(s=>s.setName('sessao').setDescription('Marcar ou reagendar a próxima sessão').addStringOption(idOption).addStringOption(dateOption).addIntegerOption(reminderOption))
 .addSubcommand(s=>s.setName('remover').setDescription('Remover um jogador aprovado da campanha').addStringOption(idOption).addUserOption(o=>o.setName('jogador').setDescription('Jogador a remover').setRequired(true)))
 .addSubcommand(s=>s.setName('atualizar').setDescription('Sincronizar banner com cargos reais').addStringOption(idOption))
 .addSubcommand(s=>s.setName('inscricoes').setDescription('Abrir ou fechar inscrições').addStringOption(idOption).addBooleanOption(o=>o.setName('abertas').setDescription('Abrir inscrições?').setRequired(true)));
const admin=i=>i.memberPermissions?.has(P.Administrator);
const manager=(i,c)=>admin(i)||i.user.id===c.masterId;
const btn=(id,label,style)=>new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style);
const timestamp=ms=>Math.floor(ms/1000);
const texts={already:'Você já está inscrito.',pending:'Você já tem um pedido pendente.',closed:'As inscrições estão fechadas.',full:'A campanha está lotada.',stale:'Este pedido já foi resolvido ou cancelado.'};
const say=(i,text)=>i.editReply({content:text,allowedMentions:noPing});
const deny=(i,status)=>say(i,`❌ ${texts[status]}`);
async function roster(guild,c){ const role=await guild.roles.fetch(c.roleId); if(!role||!role.editable||role.managed||role.permissions.bitfield!==0n) throw Error('Cargo da campanha inválido, com permissões extras ou acima do bot.'); const members=new Map();let after;for(;;){const page=await guild.members.list({limit:1000,...(after?{after}:{})});for(const [id,member] of page)members.set(id,member);if(page.size<1000)break;const cursor=[...page.keys()].reduce((max,id)=>BigInt(id)>BigInt(max)?id:max,'0');if(after&&BigInt(cursor)<=BigInt(after))throw Error('A paginação dos membros não avançou.');after=cursor;}return {role,members,ids:playerIds(members,c)}; }
function controls(c){return [new ActionRowBuilder().addComponents(btn(`rpg:join:${c.id}`,'Solicitar vaga',ButtonStyle.Success),btn(`rpg:leave:${c.id}`,'Sair / cancelar pedido',ButtonStyle.Secondary),btn(`rpg:toggle:${c.id}`,c.open?'Fechar inscrições':'Abrir inscrições',ButtonStyle.Primary))];}
function embed(c,ids){const available=Math.max(0,c.capacity-ids.length);const fields=[{name:'Mestre',value:`<@${c.masterId}>`,inline:true},{name:'Sistema',value:c.system||'Não informado',inline:true},{name:'Vagas',value:`${ids.length}/${c.capacity} • ${available} livres`,inline:true},{name:'Inscrições',value:!c.open?'🔒 Fechadas':!available?'🔴 Lotada':'🟢 Abertas — mediante aprovação'},{name:'Jogadores inscritos',value:ids.length?ids.map(id=>`<@${id}>`).join('\n'):'Nenhum jogador aprovado.'},{name:'Próxima sessão',value:c.session?`<t:${timestamp(c.session.at)}:F> (<t:${timestamp(c.session.at)}:R>)`:'A definir'}];return new EmbedBuilder().setTitle(c.title).setDescription(c.description).setColor(!c.open||!available?0xed4245:0xb38a49).addFields(fields).setFooter({text:`ID: ${c.id}`});}
async function refresh(guild,c,ids){const ch=await guild.channels.fetch(c.bannerChannelId);const msg=await ch.messages.fetch(c.messageId);const e=embed(c,ids);const image=msg.embeds[0]?.image?.url;if(image)e.setImage(image);await msg.edit({embeds:[e],components:controls(c),allowedMentions:noPing});}
async function refreshSafe(guild,c,ids){try{await refresh(guild,c,ids);return '';}catch(e){console.error('Falha ao atualizar banner',e);return '\n⚠️ Banner desatualizado. Use /campanha atualizar.';}}
async function dm(userId,text){try{await (await client.users.fetch(userId)).send({content:text,allowedMentions:noPing});return true;}catch{return false;}}
async function postCampaign(i){if(!admin(i))return say(i,'❌ Apenas administradores podem criar campanhas.');if(channelId&&i.channelId!==channelId)return say(i,`❌ Publique em <#${channelId}>.`);
 const master=i.options.getUser('mestre',true); if(master.bot||!(await i.guild.members.fetch(master.id)))return say(i,'❌ Escolha um mestre humano do servidor.');
 const banner=i.options.getAttachment('banner');if(banner&&(!banner.contentType?.startsWith('image/')||! /\.(png|jpe?g|gif|webp)$/i.test(banner.name)))return say(i,'❌ Envie PNG, JPG, GIF ou WEBP.');
 const date=i.options.getString('data'),minutes=i.options.getInteger('aviso')??60;
 let session=null;if(date){try{session={at:parseSession(date),minutes,sent:false};}catch(e){return say(i,`❌ ${e.message}`);}}
 let id; do { id=randomUUID().slice(0,8); } while(Object.hasOwn(campaigns,id));
 const c={id,title:i.options.getString('titulo',true),description:i.options.getString('descricao',true),capacity:i.options.getInteger('vagas',true),masterId:master.id,system:i.options.getString('sistema'),open:true,pending:{},session,reminderMinutes:minutes,bannerChannelId:i.channelId};
 const created=[]; let post;
 try{const role=await i.guild.roles.create({name:`RPG • ${c.title}`,permissions:[],reason:'Cargo exclusivo da campanha'});created.push(role);c.roleId=role.id;
 const access=[P.ViewChannel,P.SendMessages,P.ReadMessageHistory,P.Connect,P.Speak,P.AttachFiles,P.EmbedLinks];
 const common=[{id:i.guild.id,deny:[P.ViewChannel]},{id:client.user.id,allow:access},{id:master.id,allow:access}];
 const shared=[...common,{id:role.id,allow:access}];
 const category=await i.guild.channels.create({name:c.title,type:ChannelType.GuildCategory,permissionOverwrites:shared});created.push(category);c.categoryId=category.id;
 const make=async(name,type=ChannelType.GuildText,overwrites=shared)=>{const ch=await i.guild.channels.create({name,type,parent:category.id,permissionOverwrites:overwrites});created.push(ch);return ch.id;};
 c.noticeChannelId=await make('avisos');await make('chat-da-campanha');await make('fichas');c.reviewChannelId=await make('inscricoes-pendentes',ChannelType.GuildText,[...common,{id:role.id,deny:[P.ViewChannel]}]);await make('Sessão de RPG',ChannelType.GuildVoice);
 const e=embed(c,[]),files=[];if(banner){const name=`banner.${banner.name.split('.').pop().toLowerCase()}`;files.push({attachment:banner.url,name});e.setImage(`attachment://${name}`);}
 post=await i.channel.send({embeds:[e],components:controls(c),files,allowedMentions:noPing});c.messageId=post.id;campaigns[c.id]=c;store.save();
 }catch(e){delete campaigns[c.id];if(post)await post.delete().catch(console.error);for(const item of created.reverse())await item.delete().catch(console.error);throw e;}
 await say(i,`✅ Campanha criada! ${post.url}\nID: ${c.id}\nCanal de aprovação: <#${c.reviewChannelId}>`);
}
async function commandHandler(i){await i.deferReply({flags:MessageFlags.Ephemeral});const sub=i.options.getSubcommand();if(sub==='publicar')return lock('create',()=>postCampaign(i));const c=campaigns[i.options.getString('id',true).trim()];if(!c)return say(i,'❌ Campanha não encontrada.');if(!manager(i,c))return say(i,'❌ Apenas o mestre responsável ou um administrador pode gerenciar esta campanha.');
 return lock(c.id,async()=>{const r=await roster(i.guild,c);
 if(sub==='remover'){
  const target=i.options.getUser('jogador',true);
  if(target.id===c.masterId)return say(i,'❌ Não é possível remover o mestre responsável.');
  if(!r.ids.includes(target.id))return say(i,'❌ Este jogador não está inscrito nesta campanha.');
  await r.members.get(target.id).roles.remove(r.role,'Remoção administrativa da campanha por '+i.user.id);
  r.ids=r.ids.filter(id=>id!==target.id);
  if(c.pending[target.id]){delete c.pending[target.id];store.save();}
  const warning=await refreshSafe(i.guild,c,r.ids);
  const notified=await dm(target.id,'📜 Você foi removido da campanha **'+c.title+'** pelo mestre ou pela administração.');
  return say(i,'✅ <@'+target.id+'> foi removido da campanha. A vaga foi liberada.'+(notified?'':' A DM não pôde ser entregue.')+warning);
 }
 if(sub==='sessao'){let at;try{at=parseSession(i.options.getString('data',true));}catch(e){return say(i,`❌ ${e.message}`);}const minutes=i.options.getInteger('aviso')??c.reminderMinutes??60;c.reminderMinutes=minutes;c.session={at,minutes,sent:false};store.save();}else if(sub==='inscricoes'){c.open=i.options.getBoolean('abertas',true);store.save();}const warning=await refreshSafe(i.guild,c,r.ids);return say(i,`✅ Campanha atualizada.${warning}`);});}
async function finishReview(i,c,userId,requestId,action,r){if(!manager(i,c))return say(i,'❌ Apenas o mestre ou administrador pode decidir.');if(c.pending[userId]?.id!==requestId)return deny(i,'stale');
 if(action==='approve'){const status=approvalStatus(c,userId,requestId,r.ids);if(status!=='ok'&&status!=='already')return deny(i,status);const member=r.members.get(userId);if(!member||member.user.bot)return say(i,'❌ Jogador não está no servidor. Recuse o pedido para removê-lo.');if(status==='ok'){await member.roles.add(r.role,'Inscrição aprovada pelo mestre');r.ids.push(userId);}}
 delete c.pending[userId];store.save();const approved=action==='approve';const notified=await dm(userId,approved?`✅ Seu pedido para **${c.title}** foi aprovado! Acesse os canais da campanha.`:`❌ Seu pedido para **${c.title}** foi recusado.`);
 try{await i.message.edit({content:`${approved?'✅ Aprovado':'❌ Recusado'} — <@${userId}>`,components:[],allowedMentions:noPing});}catch(e){console.error(e);}const warning=await refreshSafe(i.guild,c,r.ids);return say(i,`${approved?'✅ Jogador aprovado.':'✅ Pedido recusado.'}${notified?'':' A DM não pôde ser entregue.'}${warning}`);}
async function buttonHandler(i){const [,action,id,userId,requestId]=i.customId.split(':');const c=campaigns[id];await i.deferReply({flags:MessageFlags.Ephemeral});if(!c||i.message.author.id!==client.user.id)return say(i,'❌ Banner antigo ou campanha não encontrada.');
 const reviewing=['approve','reject'].includes(action);if(reviewing?i.channelId!==c.reviewChannelId:i.message.id!==c.messageId)return say(i,'❌ Botão inválido.');
 return lock(c.id,async()=>{if((reviewing||action==='toggle')&&!manager(i,c))return say(i,'❌ Apenas o mestre responsável ou administrador pode usar este botão.');const r=await roster(i.guild,c),uid=i.user.id;
 if(reviewing)return finishReview(i,c,userId,requestId,action,r);
 if(action==='toggle'){c.open=!c.open;store.save();return say(i,`✅ Inscrições ${c.open?'abertas':'fechadas'}.${await refreshSafe(i.guild,c,r.ids)}`);}
 if(action==='join'){if(i.user.bot||uid===c.masterId)return say(i,'❌ O mestre já possui acesso e não ocupa vaga.');const status=requestStatus(c,uid,r.ids);if(status!=='ok')return deny(i,status);const req=randomUUID().slice(0,8);c.pending[uid]={id:req};store.save();try{const ch=await i.guild.channels.fetch(c.reviewChannelId);const msg=await ch.send({content:`<@${c.masterId}> • Nova solicitação: <@${uid}>\nVagas ocupadas no momento: ${r.ids.length}/${c.capacity}`,allowedMentions:{parse:[],users:[c.masterId]},components:[new ActionRowBuilder().addComponents(btn(`rpg:approve:${id}:${uid}:${req}`,'Aprovar',ButtonStyle.Success),btn(`rpg:reject:${id}:${uid}:${req}`,'Recusar',ButtonStyle.Danger))]});c.pending[uid].messageId=msg.id;store.save();}catch(e){delete c.pending[uid];store.save();throw e;}return say(i,'📜 Pedido enviado! Aguarde a aprovação do mestre.');}
 if(action==='leave'){let changed=false;if(c.pending[uid]){const old=c.pending[uid];delete c.pending[uid];store.save();changed=true;if(old.messageId)try{const ch=await i.guild.channels.fetch(c.reviewChannelId);await (await ch.messages.fetch(old.messageId)).edit({content:`Pedido cancelado — <@${uid}>`,components:[],allowedMentions:noPing});}catch(e){console.error(e);}}if(r.ids.includes(uid)){await r.members.get(uid).roles.remove(r.role,'Saída voluntária da campanha');r.ids=r.ids.filter(id=>id!==uid);changed=true;}return say(i,changed?`✅ Saída ou cancelamento concluído.${await refreshSafe(i.guild,c,r.ids)}`:'❌ Você não está inscrito nem possui pedido pendente.');}
 return say(i,'❌ Botão desconhecido.');});}
let ticking=false;
async function tick(){if(ticking)return;ticking=true;try{const guild=await client.guilds.fetch(guildId);for(const c of Object.values(campaigns)){if(!reminderDue(c,Date.now()))continue;try{await lock(c.id,async()=>{if(!reminderDue(c,Date.now()))return;const r=await roster(guild,c);const users=[...new Set([c.masterId,...r.ids])];const ch=await guild.channels.fetch(c.noticeChannelId);await ch.send({content:`⏰ ${users.map(id=>`<@${id}>`).join(' ')}\n**Lembrete: ${c.title}** — a sessão começa <t:${timestamp(c.session.at)}:R> (<t:${timestamp(c.session.at)}:F>).`,allowedMentions:{parse:[],users}});c.session.sent=true;store.save();});}catch(e){console.error('Lembrete não enviado',c.id,e);}}}finally{ticking=false;}}
client.once(Events.ClientReady,async c=>{try{const guild=await c.guilds.fetch(guildId);await guild.commands.create(command.toJSON());console.log(`Online: ${c.user.tag} — ${guild.name}`);void tick().catch(console.error);setInterval(()=>void tick().catch(console.error),30000).unref();}catch(e){console.error(e);c.destroy();process.exitCode=1;}});
client.on(Events.InteractionCreate,async i=>{if(!i.inGuild()||i.guildId!==guildId)return;try{if(i.isChatInputCommand()&&i.commandName==='campanha')await commandHandler(i);else if(i.isButton()&&i.customId.startsWith('rpg:'))await buttonHandler(i);}catch(e){console.error('[Taverneiro] Falha na interação:',i.isButton()?i.customId:i.commandName,e);try{const content='❌ Não foi possível concluir. Confira o console do Taverneiro para identificar a causa e tente novamente.';if(i.deferred||i.replied)await say(i,content);else await i.reply({content,flags:MessageFlags.Ephemeral,allowedMentions:noPing});}catch(err){console.error(err);}}});
client.on(Events.GuildMemberUpdate,(oldMember,newMember)=>{if(newMember.guild.id!==guildId)return;for(const c of Object.values(campaigns)){if(oldMember.roles.cache.has(c.roleId)!==newMember.roles.cache.has(c.roleId))void lock(c.id,async()=>{const r=await roster(newMember.guild,c);await refreshSafe(newMember.guild,c,r.ids);}).catch(console.error);}});
client.on(Events.GuildMemberRemove,member=>{if(member.guild.id!==guildId)return;for(const c of Object.values(campaigns)){if(member.roles.cache.has(c.roleId)||c.pending[member.id])void lock(c.id,async()=>{delete c.pending[member.id];store.save();const r=await roster(member.guild,c);await refreshSafe(member.guild,c,r.ids);}).catch(console.error);}});
client.login(token).catch(e=>{console.error(e);process.exitCode=1;});
