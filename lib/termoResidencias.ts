import { MARCA } from '@/lib/propostas/marca'

// Termo de uso e privacidade do controle de manutenção das residências.
// Mudou o texto? Some 1 em VERSAO e troque a data: o cliente precisa aceitar de novo.
// O texto aceito fica copiado no registro do aceite, então a versão antiga não se perde.
export const VERSAO_TERMO = 1
export const DATA_TERMO = '2026-12-30'
/** Dias de aviso antes de encerrar e, depois, para apagar os dados. */
const DIAS = 30

export const TERMO: { titulo: string; itens: string[] }[] = [
  {
    titulo: 'O que é este controle',
    itens: [
      `É uma página da ${MARCA.razaoSocial}, CNPJ 03.709.796/0001-44, para você acompanhar a manutenção dos aparelhos de ar-condicionado da sua casa.`,
      'É gratuito. Você não precisa contratar nada da MARV para usar e pode registrar serviços de qualquer empresa.',
      'Não é contrato de manutenção, garantia, seguro nem monitoramento dos aparelhos. Serviços contratados com a MARV têm orçamento e condições próprios.',
    ],
  },
  {
    titulo: 'Prazos e avisos',
    itens: [
      'As datas são lembretes, calculadas com o que foi registrado aqui. Se faltar um serviço ou uma data estiver errada, o prazo também estará.',
      'O manual do fabricante e as condições da garantia do aparelho valem mais do que as datas desta página.',
      'O pedido pelo WhatsApp só vale como agendamento depois que a empresa confirmar. Não use esta página em emergências.',
      'Quem registra um serviço responde pelo que informou. A MARV não confere os registros feitos por você sobre serviços de outras empresas.',
    ],
  },
  {
    titulo: 'Guarde os originais',
    itens: [
      'Esta página não substitui a nota fiscal, o certificado de garantia nem os relatórios de serviço. Guarde os originais.',
      'A MARV toma cuidados para proteger os dados, mas o sistema pode ficar fora do ar, falhar ou perder informações. Não prometemos funcionamento sem interrupção nem guarda permanente.',
      'Você pode baixar os dados da casa a qualquer momento, no fim da página. Faça isso de vez em quando.',
    ],
  },
  {
    titulo: 'Encerramento',
    itens: [
      'Você pode deixar de usar quando quiser e pedir que tudo seja apagado.',
      `A MARV pode encerrar este controle, para você ou para todos, avisando pelo telefone cadastrado com pelo menos ${DIAS} dias de antecedência, para você baixar os dados. Se algo fora do nosso controle impedir esse prazo, avisaremos assim que possível.`,
      'O encerramento não muda a garantia nem as condições de serviços já contratados com a MARV.',
    ],
  },
  {
    titulo: 'Responsabilidade',
    itens: [
      'Por ser um controle gratuito e de apoio, a MARV não assume a obrigação de lembrar você de cada manutenção. A decisão de fazer a manutenção, e quando, é sua.',
      'A MARV não responde por informação errada registrada por outras pessoas nem por serviço feito por outras empresas.',
      'Nada neste termo reduz os direitos que a lei garante a você, incluindo os do Código de Defesa do Consumidor e os da Lei Geral de Proteção de Dados.',
    ],
  },
  {
    titulo: 'Seus dados',
    itens: [
      'Guardamos: nome, telefone e endereço, quando informados; os dados dos aparelhos; o histórico de serviços; a nota fiscal, se for anexada; a senha da casa, em formato protegido; e o registro deste aceite. As empresas que hospedam o sistema também podem guardar registros técnicos de acesso.',
      'Usamos para manter este controle, que você aceitou usar, atender seus pedidos e lembrar você das preventivas. Se não quiser receber lembretes, é só avisar.',
      'Não vendemos seus dados. Têm acesso a equipe da MARV e as empresas de tecnologia que hospedam o sistema, que podem usar servidores fora do Brasil. Mensagens enviadas pelo WhatsApp seguem as regras do WhatsApp.',
      'Quem tiver o link ou o QR vê os aparelhos e o histórico. Telefone e endereço não aparecem, e a nota fiscal exige a senha. Compartilhe só com quem você confia e, se o link vazar, peça à MARV para desativar.',
      `Guardamos os dados enquanto o controle estiver em uso. No encerramento ou a seu pedido, apagamos em até ${DIAS} dias, salvo o que a lei mandar guardar. O registro deste aceite fica guardado por até 5 anos depois disso, para defesa de direitos.`,
      'Se houver um incidente de segurança que possa causar risco ou dano relevante a você, avisaremos você e a Autoridade Nacional de Proteção de Dados.',
    ],
  },
  {
    titulo: 'Seus direitos',
    itens: [
      'Você pode pedir para saber quais dados temos, corrigir, receber uma cópia, apagar ou se opor ao uso, sem custo.',
      `Para isso, ou para qualquer dúvida, fale com a MARV pelos telefones ${MARCA.telefones}. Você também pode reclamar à Autoridade Nacional de Proteção de Dados e aos órgãos de defesa do consumidor.`,
    ],
  },
  {
    titulo: 'Mudanças neste termo',
    itens: ['Se o termo mudar, a página pedirá um novo aceite antes de você registrar outros serviços.'],
  },
]

/** O texto corrido que fica guardado junto do aceite. */
export const textoTermo = () => [
  `Termo de uso e privacidade, versão ${VERSAO_TERMO}, de ${DATA_TERMO}`,
  ...TERMO.map((s, i) => [`${i + 1}. ${s.titulo}`, ...s.itens.map(x => `- ${x}`)].join('\n')),
].join('\n\n')

export const FRASE_ACEITE = 'Li e aceito o termo de uso e privacidade.'
