/* Leitura de nota fiscal: XML da NF-e, foto (OCR no aparelho) ou Claude (foto/PDF) */
import { parseTextoNota, parseXmlNfe, itensDoClaude } from './parser.js';

const App = window.App;
const $ = s => document.querySelector(s);
const { num, brl, fmtNum, esc } = App;

const TESSERACT_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.esm.min.js';
const ANTHROPIC_SDK_URL = 'https://cdn.jsdelivr.net/npm/@anthropic-ai/sdk@1.4.0/+esm';

let itens = []; // linhas da tabela
let ultimosSalvos = [];
document.addEventListener('arredondamento', () => { if (itens.length) renderTabela(); });
document.getElementById('nWhats').addEventListener('click', () => App.abrirListaWhats(ultimosSalvos));

// ------------------------------------------------------------------ status
function status(msg, erro = false) {
  const el = $('#nStatus');
  el.classList.toggle('oculto', !msg);
  el.classList.toggle('erro', erro);
  el.textContent = msg || '';
}

// ------------------------------------------------------------------ entrada de arquivo
$('#nFoto').addEventListener('change', e => processarArquivo(e.target.files[0], e.target));
$('#nGaleria').addEventListener('change', e => processarArquivo(e.target.files[0], e.target));
$('#nArquivo').addEventListener('change', e => processarArquivo(e.target.files[0], e.target));

async function processarArquivo(arquivo, input) {
  if (!arquivo) { status('Nenhum arquivo foi escolhido.', true); return; }
  input.value = '';
  $('#nTexto').textContent = '';
  $('#nWhatsBox').classList.add('oculto');
  const ehXml = /xml/i.test(arquivo.type) || /\.xml$/i.test(arquivo.name);
  const ehPdf = arquivo.type === 'application/pdf' || /\.pdf$/i.test(arquivo.name);
  const ehImagem = /^image\//i.test(arquivo.type) || /\.(jpe?g|png|heic|heif|webp|gif)$/i.test(arquivo.name);
  if (!ehXml && !ehPdf && !ehImagem) {
    status(`Este arquivo (${arquivo.name || 'sem nome'}) não é foto, PDF nem XML de nota.`, true);
    return;
  }
  status(`Arquivo recebido (${(arquivo.size / 1048576).toFixed(1).replace('.', ',')} MB). Preparando…`);
  const metodo = document.querySelector('input[name=metodo]:checked').value;

  const previa = $('#nPrevia');
  if (!ehXml && !ehPdf) { previa.src = URL.createObjectURL(arquivo); previa.classList.remove('oculto'); }
  else previa.classList.add('oculto');

  try {
    let lidos;
    if (ehXml) {
      status('Lendo XML da nota…');
      lidos = parseXmlNfe(await arquivo.text());
      lidos.conferencia = conferir(lidos, 0);
      $('#nTexto').textContent = '(arquivo XML — valores exatos da nota)';
    } else if (metodo === 'claude' || ehPdf) {
      if (!App.db.config.apiKey) {
        status(ehPdf ? 'Para ler PDF é preciso a chave de API do Claude (aba Ajustes).' : 'Cole a chave de API do Claude na aba Ajustes, ou escolha "Leitura no aparelho".', true);
        return;
      }
      status('Enviando para o Claude ler a nota… (pode levar até 1 minuto)');
      lidos = await lerComClaude(arquivo, ehPdf);
    } else {
      lidos = await lerComOcr(arquivo);
      lidos.conferencia = conferir(lidos, 0);
    }
    if (!lidos.length) {
      status('Não encontrei itens com preço. Tente uma foto mais reta e nítida, ou adicione as linhas manualmente.', true);
    } else {
      const c = lidos.conferencia || {};
      let msg = `${lidos.length} item(ns) encontrados.`;
      if (c.descontos > 0) msg += ` Descontos de ${brl(c.descontos)} já tirados do custo.`;
      if (c.ok === true) msg += ` ✓ Confere com o valor da nota (${brl(c.aPagar)}).`;
      if (c.ok === false) msg += ` ⚠ A soma dos itens (${brl(c.soma)}) não bate com o valor a pagar (${brl(c.aPagar)}) — confira linha por linha.`;
      else msg += ' Confira os valores antes de salvar.';
      status(msg, c.ok === false);
    }
    montarItens(lidos);
  } catch (err) {
    console.error(err);
    status('Erro ao ler a nota: ' + (err.message || err), true);
  }
}

// ------------------------------------------------------------------ OCR no aparelho (Tesseract)
/** Abre a foto de jeito compatível com iPhone (HEIC, fotos grandes, girada) */
async function abrirImagem(arquivo) {
  try {
    return await createImageBitmap(arquivo, { imageOrientation: 'from-image' });
  } catch (e1) {
    // alternativa: <img>, que no iPhone abre também fotos HEIC
    const url = URL.createObjectURL(arquivo);
    try {
      const img = new Image();
      img.decoding = 'async';
      img.src = url;
      await img.decode();
      return img;
    } catch (e2) {
      throw new Error('não consegui abrir esta foto. Tente tirar um print (captura de tela) da foto e escolher o print, ou use "Tirar foto".');
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
  }
}

async function reduzirImagem(arquivo, maxLado, tipo = 'image/jpeg', qualidade = 0.88, cinza = false) {
  const img = await abrirImagem(arquivo);
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
  if (!w || !h) throw new Error('a foto parece vazia ou corrompida');
  const escala = Math.min(1, maxLado / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.round(w * escala); c.height = Math.round(h * escala);
  const ctx = c.getContext('2d');
  if (cinza && 'filter' in ctx) ctx.filter = 'grayscale(1) contrast(1.4)';
  ctx.drawImage(img, 0, 0, c.width, c.height);
  if (img.close) img.close();
  const blob = await new Promise(res => c.toBlob(res, tipo, qualidade));
  if (!blob) throw new Error('o celular não conseguiu preparar a foto (memória). Tente de novo ou use um print da foto.');
  return blob;
}

async function lerComOcr(arquivo) {
  status('Carregando leitor de texto (na primeira vez baixa ~15 MB)…');
  const mod = await import(TESSERACT_URL);
  // a versão ESM do Tesseract exporta tudo dentro de "default"
  const createWorker = mod.createWorker || (mod.default && mod.default.createWorker);
  if (typeof createWorker !== 'function') throw new Error('não consegui carregar o leitor de texto. Verifique a internet e tente de novo.');
  const worker = await createWorker('por', 1, {
    logger: m => {
      if (m.status === 'recognizing text') status(`Lendo a nota… ${Math.round(m.progress * 100)}%`);
    }
  });
  try {
    await worker.setParameters({ preserve_interword_spaces: '1' });
    const img = await reduzirImagem(arquivo, 2400, 'image/png', 1, true);
    const { data } = await worker.recognize(img);
    $('#nTexto').textContent = data.text;
    return parseTextoNota(data.text);
  } finally {
    await worker.terminate();
  }
}

// ------------------------------------------------------------------ Claude (foto ou PDF)
const ESQUEMA_ITENS = {
  type: 'object',
  properties: {
    itens: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          descricao: { type: 'string', description: 'Descrição do produto como está na nota' },
          quantidade: { type: 'number' },
          unidade: { type: 'string', description: 'UN, CX, FD, KG, PCT...' },
          valor_unitario: { type: 'number', description: 'Valor unitário em reais, como na nota' },
          valor_total: { type: 'number', description: 'Valor total do item em reais, ANTES do desconto, como impresso na coluna de total' },
          desconto: { type: 'number', description: 'Desconto deste item em reais (linha "desconto sobre item" logo abaixo dele). 0 se não houver.' },
          nome_completo: { type: 'string', description: 'Nome do produto por extenso, sem abreviações, como o cliente entende numa lista de preços: tipo + marca + variação + tamanho. Ex.: "MILHO PIP YOKI 500G" → "Milho de Pipoca Yoki 500g"' },
          codigo_barras: { type: 'string', description: 'Código de barras (EAN/GTIN) do item se estiver impresso na nota; vazio se não houver' },
          unidades_por_embalagem: { type: 'number', description: 'Quantas unidades vêm dentro de cada caixa/fardo/pacote, se a descrição indicar (ex.: CX12, 12X1L, FD 6UN). 1 se não houver.' }
        },
        required: ['descricao', 'nome_completo', 'quantidade', 'unidade', 'valor_unitario', 'valor_total', 'desconto', 'codigo_barras', 'unidades_por_embalagem'],
        additionalProperties: false
      }
    },
    soma_valor_total: { type: 'number', description: 'Valor total dos produtos impresso na nota (antes dos descontos), 0 se não houver' },
    desconto_total: { type: 'number', description: 'Desconto total impresso na nota, 0 se não houver' },
    valor_a_pagar: { type: 'number', description: 'Valor a pagar / valor da nota impresso no fim, 0 se não houver' }
  },
  required: ['itens', 'soma_valor_total', 'desconto_total', 'valor_a_pagar'],
  additionalProperties: false
};

function paraBase64(blob) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(',')[1]);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(blob);
  });
}

async function lerComClaude(arquivo, ehPdf) {
  const dadosArquivo = ehPdf ? arquivo : await reduzirImagem(arquivo, 2000);
  const anexo = ehPdf
    ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: await paraBase64(dadosArquivo) } }
    : { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: await paraBase64(dadosArquivo) } };
  status(`Foto preparada (${Math.round(dadosArquivo.size / 1024)} KB). Enviando para o Claude ler… (pode levar até 1 minuto)`);

  const { default: Anthropic } = await import(ANTHROPIC_SDK_URL);
  const client = new Anthropic({ apiKey: App.db.config.apiKey, dangerouslyAllowBrowser: true });

  let resp;
  try {
    resp = await client.beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: ESQUEMA_ITENS } },
      messages: [{
        role: 'user',
        content: [
          anexo,
          {
            type: 'text',
            text: 'Esta é uma nota fiscal de compra de mercadorias (NF-e/DANFE, NFC-e ou cupom) de um mercado. ' +
              'Liste TODOS os itens/produtos da nota, na ordem em que aparecem, com quantidade, unidade, valor unitário e valor total. ' +
              'Use os números exatamente como impressos (em reais, ponto como separador decimal no JSON). ' +
              'Não inclua linhas de totais, impostos, frete ou formas de pagamento como itens. ' +
              'DESCONTOS POR ITEM: em cupons como os do Atacadão, abaixo de cada produto pode vir uma linha "desconto sobre item" com um valor; ' +
              'esse valor é o desconto do produto de CIMA e vai no campo "desconto" dele (não é um item). ' +
              'Em foto inclinada o número do desconto pode parecer meia linha deslocado; associe pela ordem. Item sem essa linha tem desconto 0. ' +
              'QUANTIDADE: use a coluna Qtde (ex.: "1X370G 6 UND9" → quantidade 6, unidade UND; "12X1L 1 CXA2" → quantidade 1, unidade CXA). ' +
              'O "NX" antes do tamanho é quantas unidades vêm na embalagem → unidades_por_embalagem (1X370G → 1; 12X1L → 12; 6X500ML → 6). ' +
              'CONFERÊNCIA: a soma de valor_total dos itens deve bater com o valor total da nota, e a soma dos descontos com o desconto total; ' +
              'se não bater, releia antes de responder. Preencha soma_valor_total, desconto_total e valor_a_pagar com o que está impresso no fim. ' +
              'Se um valor estiver ilegível, estime pelo total ÷ quantidade. ' +
              'NOMES: em "descricao" copie o texto como está na nota; em "nome_completo" escreva o nome por extenso, sem abreviações, ' +
              'com acentos e marca (ex.: "MILHO PIP YOKI 500G" → "Milho de Pipoca Yoki 500g"; "CR LEITE NESTLE 200G" → "Creme de Leite Nestlé 200g"). ' +
              'Não invente marca nem tamanho que não estejam na nota.'
          }
        ]
      }]
    });
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) throw new Error('chave de API inválida (confira na aba Ajustes)');
    if (err instanceof Anthropic.PermissionDeniedError) throw new Error('a chave não tem permissão para usar este modelo');
    if (err instanceof Anthropic.RateLimitError) throw new Error('muitas leituras seguidas ou sem créditos — aguarde um pouco');
    if (err instanceof Anthropic.APIConnectionError) throw new Error('sem conexão com a internet');
    if (err instanceof Anthropic.APIError) throw new Error(`serviço respondeu ${err.status}: ${err.message}`);
    throw err;
  }

  if (resp.stop_reason === 'refusal') throw new Error('o Claude não conseguiu processar esta imagem');
  if (resp.stop_reason === 'max_tokens') throw new Error('a nota é grande demais para uma leitura; tente fotografar em partes');
  const texto = resp.content.filter(b => b.type === 'text').map(b => b.text).join('');
  const dados = JSON.parse(texto);
  $('#nTexto').textContent = dados.itens.map(i =>
    `${i.descricao} | ${i.quantidade} ${i.unidade} x ${i.valor_unitario} = ${i.valor_total}${i.desconto ? ` − desc. ${i.desconto}` : ''}`).join('\n') +
    `\n\nTotal da nota: ${dados.soma_valor_total} · Desconto: ${dados.desconto_total} · A pagar: ${dados.valor_a_pagar}`;
  const itens = itensDoClaude(dados);
  itens.conferencia = conferir(itens, dados.valor_a_pagar || (dados.soma_valor_total - dados.desconto_total));
  return itens;
}

/** Soma (total − desconto) dos itens e compara com o valor a pagar da nota */
function conferir(itens, aPagar) {
  const soma = itens.reduce((s, i) => s + (i.total || 0) - (i.desconto || 0), 0);
  const descontos = itens.reduce((s, i) => s + (i.desconto || 0), 0);
  if (!(aPagar > 0)) return { ok: null, soma, descontos };
  return { ok: Math.abs(soma - aPagar) <= 0.05, soma, descontos, aPagar };
}

// ------------------------------------------------------------------ corrigir nomes abreviados (lista do WhatsApp)
window.corrigirNomesComClaude = async function (produtos) {
  const { default: Anthropic } = await import(ANTHROPIC_SDK_URL);
  const client = new Anthropic({ apiKey: App.db.config.apiKey, dangerouslyAllowBrowser: true });
  const esquema = {
    type: 'object',
    properties: {
      nomes: {
        type: 'array',
        items: {
          type: 'object',
          properties: { id: { type: 'string' }, nome: { type: 'string' } },
          required: ['id', 'nome'], additionalProperties: false
        }
      }
    },
    required: ['nomes'], additionalProperties: false
  };
  let resp;
  try {
    resp = await client.beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema', schema: esquema } },
      messages: [{
        role: 'user',
        content: 'Estes são nomes de produtos de um mercado, que vão numa lista de preços enviada aos clientes pelo WhatsApp. ' +
          'Muitos vieram de notas fiscais, com abreviações. Para cada um, devolva o nome por extenso, fácil de entender: ' +
          'tipo do produto + marca + variação + tamanho, com acentos, maiúscula só no início das palavras e nas marcas, ' +
          'medidas como 500g, 1kg, 2L, 350ml (ex.: "Milho Pip Yoki 500g" → "Milho de Pipoca Yoki 500g"). ' +
          'Não invente marca, sabor nem tamanho. Se o nome já estiver bom ou você não souber a abreviação, devolva igual. ' +
          '"nota" é o texto original da nota, quando existir. Devolva todos os ids.\n\n' + JSON.stringify(produtos)
      }]
    });
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) throw new Error('chave de API inválida');
    if (err instanceof Anthropic.RateLimitError) throw new Error('sem créditos ou muitas chamadas seguidas');
    if (err instanceof Anthropic.APIConnectionError) throw new Error('sem internet');
    if (err instanceof Anthropic.APIError) throw new Error(`serviço respondeu ${err.status}`);
    throw err;
  }
  if (resp.stop_reason === 'refusal') throw new Error('o Claude recusou o pedido');
  if (resp.stop_reason === 'max_tokens') throw new Error('lista grande demais; filtre menos produtos');
  const texto = resp.content.filter(b => b.type === 'text').map(b => b.text).join('');
  return JSON.parse(texto).nomes || [];
};

// ------------------------------------------------------------------ tabela de conferência
function categoriaPadrao() { return App.db.categorias[0].id; }

function montarItens(lidos) {
  const cat = $('#nCategoriaTodos').value || categoriaPadrao();
  itens = lidos.map(l => {
    const it = { nome: l.descricao, nomeLegivel: l.nomeLegivel || '', ean: l.ean || '' };
    reconhecer(it);
    // Se reconheceu o produto, reaproveita ramo e %
    const existente = vinculado(it);
    const categoriaId = existente ? existente.categoriaId : cat;
    return {
      ...it,
      marcado: l.confiavel !== false,
      custoEmb: Math.round(l.valorUnitario * 10000) / 10000,
      desconto: l.desconto || 0,
      total: l.total || 0,
      quantidade: l.quantidade || 1,
      unPorEmb: l.unPorEmb || 1,
      unidade: (l.unidade || '').toUpperCase(),
      categoriaId,
      margem: existente ? existente.margem : App.margemDaCategoria(categoriaId),
      precoManual: null
    };
  });
  renderTabela();
}

/** Procura produtos já salvos parecidos com o item da nota */
function reconhecer(it) {
  it.candidatos = App.encontrarParecidos(it.nome, it.ean);
  const melhor = it.candidatos[0];
  it.vinculo = melhor && melhor.score >= App.RECONHECER_AUTO ? melhor.prod.id : '';
}
const vinculado = it => (it.vinculo ? App.db.produtos.find(p => p.id === it.vinculo) : null);

const custoUn = it => (it.unPorEmb > 0 ? it.custoEmb / it.unPorEmb : it.custoEmb);

function celulaVariacao(it) {
  const prod = vinculado(it);
  const opcoes = ['<option value="">➕ produto novo</option>'].concat((it.candidatos || []).map(c =>
    `<option value="${esc(c.prod.id)}"${c.prod.id === it.vinculo ? ' selected' : ''}>${esc(c.prod.nome)} (${Math.round(c.score * 100)}%)</option>`));
  const sel = `<select data-c="vinculo" class="vinculo">${opcoes.join('')}</select>`;
  let info;
  if (!prod) info = `<div class="var novo">${it.candidatos && it.candidatos.length ? 'parecidos na lista ↑ — escolha se for o mesmo' : 'não encontrado nos salvos'}</div>`;
  else {
    const v = App.compararCusto(prod, custoUn(it));
    if (!v) info = `<div class="var igual">= mesmo custo (${brl(prod.custo)})</div>`;
    else {
      const sobe = v.diferenca > 0;
      info = `<div class="var ${sobe ? 'sobe' : 'desce'}">${sobe ? '▲' : '▼'} ${App.pct(Math.abs(v.diferencaPct))} (${sobe ? '+' : '−'}${brl(Math.abs(v.diferenca))}) · antes ${brl(v.custoAnterior)}</div>`;
    }
  }
  return `<td class="cel-vinculo">${sel}${info}</td>`;
}

function resumoVariacoes() {
  let sobe = 0, desce = 0, novos = 0, maior = null;
  itens.forEach(it => {
    if (!it.marcado) return;
    const prod = vinculado(it);
    if (!prod) { novos++; return; }
    const v = App.compararCusto(prod, custoUn(it));
    if (!v) return;
    if (v.diferenca > 0) { sobe++; if (!maior || v.diferencaPct > maior.pct) maior = { nome: it.nome, pct: v.diferencaPct }; }
    else desce++;
  });
  const el = $('#nResumoVar');
  if (!sobe && !desce) { el.innerHTML = novos ? `<div class="variacao igual">${novos} produto(s) novo(s), nenhum aumento em relação às compras anteriores.</div>` : ''; return; }
  el.innerHTML = `<div class="variacao ${sobe ? 'sobe' : 'desce'}">
    ${sobe ? `<b>▲ ${sobe} produto(s) com aumento de custo</b>${maior ? ` — maior: ${esc(maior.nome)} (+${App.pct(maior.pct)})` : ''}<br>` : ''}
    ${desce ? `▼ ${desce} produto(s) ficaram mais baratos<br>` : ''}
    ${novos ? `${novos} produto(s) novo(s)` : ''}</div>`;
}

function renderTabela() {
  $('#nResultado').classList.remove('oculto');
  resumoVariacoes();
  const marg = [...new Set(itens.filter(it => it.marcado).map(it => it.margem))];
  $('#nChips').innerHTML = App.htmlChips(marg.length === 1 ? marg[0] : NaN);
  $('#nCategoriaTodos').innerHTML = App.opcoesCategorias($('#nCategoriaTodos').value || categoriaPadrao());
  $('#nTabela tbody').innerHTML = itens.map((it, i) => {
    const calc = App.calcularPreco(custoUn(it), it.margem);
    const venda = it.precoManual ?? calc;
    return `<tr data-i="${i}" class="${it.marcado ? '' : 'desmarcado'}">
      <td><input type="checkbox" data-c="marcado" ${it.marcado ? 'checked' : ''}></td>
      <td><input type="text" data-c="nome" value="${esc(it.nome)}">${(() => {
        const prod = vinculado(it);
        const lista = prod ? prod.nome : (it.nomeLegivel || window.Reconhecer.nomeAmigavel(it.nome));
        return lista && lista !== it.nome ? `<div class="na-lista">Na lista: ${esc(lista)}</div>` : '';
      })()}</td>
      <td><input type="text" class="num dinheiro" data-c="custoEmb" inputmode="numeric" value="${fmtNum(it.custoEmb)}"></td>
      <td><input type="text" class="peq" data-c="unPorEmb" inputmode="numeric" value="${it.unPorEmb}"></td>
      <td class="custo-un">${brl(custoUn(it))}${it.desconto > 0
        ? `<div class="meta-desc" title="(${brl(it.total)} − ${brl(it.desconto)}) ÷ ${App.fmtNum(it.quantidade, 0)}">desc. ${brl(it.desconto)} já tirado</div>` : ''}</td>
      <td><select data-c="categoriaId">${App.opcoesCategorias(it.categoriaId)}</select></td>
      <td><input type="text" class="peq" data-c="margem" inputmode="decimal" value="${fmtNum(it.margem, 0)}"></td>
      <td class="venda ${it.precoManual != null ? 'manual' : ''}" title="${it.precoManual != null ? 'Preço manual (calculado ' + brl(calc) + ')' : 'Toque para ajustar'}"><button type="button" class="preco-toque" data-acao="manual">${brl(venda)} <span class="lapis">✏️</span></button></td>
      ${celulaVariacao(it)}
      <td><button class="btn-mini" data-acao="manual">Ajustar</button> <button class="btn-mini" data-acao="remover" title="Remover linha">✕</button></td>
    </tr>`;
  }).join('');
}

$('#nTabela').addEventListener('change', e => {
  const tr = e.target.closest('tr[data-i]'); if (!tr) return;
  const it = itens[tr.dataset.i]; const c = e.target.dataset.c;
  if (c === 'marcado') it.marcado = e.target.checked;
  else if (c === 'nome') { it.nome = e.target.value; it.nomeLegivel = ''; reconhecer(it); }
  else if (c === 'vinculo') {
    it.vinculo = e.target.value;
    const p = vinculado(it);
    if (p) { it.categoriaId = p.categoriaId; it.margem = p.margem; it.precoManual = null; }
  }
  else if (c === 'custoEmb') { const v = num(e.target.value); if (v >= 0) { it.custoEmb = v; it.desconto = 0; } it.precoManual = null; }
  else if (c === 'unPorEmb') { const v = num(e.target.value); if (v > 0) it.unPorEmb = v; it.precoManual = null; }
  else if (c === 'margem') { const v = num(e.target.value); if (isFinite(v)) it.margem = v; it.precoManual = null; }
  else if (c === 'categoriaId') { it.categoriaId = e.target.value; it.margem = App.margemDaCategoria(it.categoriaId); it.precoManual = null; }
  renderTabela();
});

$('#nTabela').addEventListener('click', async e => {
  const b = e.target.closest('button[data-acao]'); if (!b) return;
  const i = Number(b.closest('tr').dataset.i); const it = itens[i];
  if (b.dataset.acao === 'remover') { itens.splice(i, 1); renderTabela(); return; }
  const v = await App.pedirPrecoManual({ nome: it.nome, custo: custoUn(it), margem: it.margem, precoAtual: it.precoManual });
  if (v != null) { it.precoManual = v; it.marcado = true; renderTabela(); }
});

$('#nChips').addEventListener('click', e => {
  const b = e.target.closest('[data-margem]'); if (!b) return;
  const m = Number(b.dataset.margem);
  const marcados = itens.filter(it => it.marcado);
  marcados.forEach(it => { it.margem = m; it.precoManual = null; });
  renderTabela();
  App.aviso(`${App.pct(m)} aplicado a ${marcados.length} item(ns). Para um item só, mude na coluna %.`);
});

$('#nAplicarCat').addEventListener('click', () => {
  const cat = $('#nCategoriaTodos').value;
  itens.forEach(it => { if (it.marcado) { it.categoriaId = cat; it.margem = App.margemDaCategoria(cat); it.precoManual = null; } });
  renderTabela();
});

$('#nAdicionarLinha').addEventListener('click', () => {
  const cat = $('#nCategoriaTodos').value || categoriaPadrao();
  itens.push({ marcado: true, nome: '', ean: '', vinculo: '', candidatos: [], custoEmb: 0, unPorEmb: 1, categoriaId: cat, margem: App.margemDaCategoria(cat), precoManual: null });
  renderTabela();
  const ult = $('#nTabela tbody tr:last-child input[data-c=nome]'); if (ult) ult.focus();
});

$('#nSalvarTodos').addEventListener('click', () => {
  const sel = itens.filter(it => it.marcado && custoUn(it) > 0);
  if (!sel.length) { App.aviso('Nenhum item marcado com custo válido'); return; }
  let ajustes = 0, aumentos = 0;
  const ids = [];
  sel.forEach(it => {
    const porKg = /^KG/.test(it.unidade || '') && !(it.unPorEmb > 1);
    const prod = App.salvarProduto({ nome: it.nome, nomeExibicao: it.nomeLegivel, produtoId: it.vinculo || null, ean: it.ean, porKg, custo: Math.round(custoUn(it) * 10000) / 10000, categoriaId: it.categoriaId, margem: it.margem });
    ids.push(prod.id);
    if (prod.variacaoAgora && prod.variacaoAgora.diferenca > 0) aumentos++;
    if (it.precoManual != null) { App.registrarAjuste(prod, it.precoManual); ajustes++; }
  });
  App.salvar();
  itens = itens.filter(it => !sel.includes(it));
  renderTabela();
  if (!itens.length) $('#nResultado').classList.add('oculto');
  App.aviso(`${sel.length} produto(s) salvos${ajustes ? `, ${ajustes} com ajuste manual` : ''}${aumentos ? ` · ${aumentos} aumento(s) de custo no Histórico` : ''}`);
  ultimosSalvos = ids;
  $('#nWhatsBox').classList.remove('oculto');
  $('#nWhatsMsg').textContent = `${sel.length} produto(s) salvos.`;
});
