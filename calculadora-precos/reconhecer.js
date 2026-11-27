/* Reconhecimento de produto por nome + peso/volume + marca (+ código de barras) */
(function (global) {
  'use strict';

  // Abreviações comuns em notas fiscais → palavra completa
  const ABREV = {
    REFRIG: 'REFRIGERANTE', REFRI: 'REFRIGERANTE', RFR: 'REFRIGERANTE',
    T1: 'TIPO 1', TP1: 'TIPO 1', T2: 'TIPO 2', TP2: 'TIPO 2', TP: 'TIPO', LT: 'LATA',
    COND: 'CONDENSADO', LTE: 'LEITE', LEIT: 'LEITE',
    CAF: 'CAFE', ACUC: 'ACUCAR', ACU: 'ACUCAR', FEIJ: 'FEIJAO', FJ: 'FEIJAO',
    MARG: 'MARGARINA', CERV: 'CERVEJA', CERVJ: 'CERVEJA', AG: 'AGUA', MIN: 'MINERAL',
    BISC: 'BISCOITO', BISCT: 'BISCOITO', BOL: 'BOLACHA', DET: 'DETERGENTE', DETERG: 'DETERGENTE',
    SAB: 'SABAO', SABON: 'SABONETE', SABNT: 'SABONETE', AMAC: 'AMACIANTE', DESINF: 'DESINFETANTE',
    PAP: 'PAPEL', HIG: 'HIGIENICO', CR: 'CREME', DENT: 'DENTAL', MAC: 'MACARRAO', MACAR: 'MACARRAO',
    ESPAG: 'ESPAGUETE', OL: 'OLEO', AZ: 'AZEITE', EXT: 'EXTRA', VIRG: 'VIRGEM',
    INT: 'INTEGRAL', DESN: 'DESNATADO', SEMIDESN: 'SEMIDESNATADO', TRAD: 'TRADICIONAL',
    LIMP: 'LIMPADOR', LIQ: 'LIQUIDO', PICANT: 'PICANTE', ABS: 'ABSORVENTE', NOR: 'NORMAL',
    MIST: 'MISTURA', LACT: 'LACTEA', SANIT: 'SANITARIA', COQ: 'COQUETEL', CQQ: 'COQUETEL', ALC: 'ALCOOLICO',
    CACHAC: 'CACHACA', TROP: 'TROPICAL', MULTIUS: 'MULTIUSO', PERF: 'PERFUMADO', TRIANGUL: 'TRIANGULO',
    CHOC: 'CHOCOLATE', ACHOC: 'ACHOCOLATADO', IOG: 'IOGURTE', REQ: 'REQUEIJAO', MUSS: 'MUSSARELA',
    PRES: 'PRESUNTO', SALS: 'SALSICHA', LING: 'LINGUICA', FRG: 'FRANGO', FGO: 'FRANGO',
    CONG: 'CONGELADO', RESF: 'RESFRIADO', TEMP: 'TEMPERO', MOL: 'MOLHO', TOM: 'TOMATE',
    EXTR: 'EXTRATO', MAION: 'MAIONESE', FAR: 'FARINHA', TRIG: 'TRIGO', MAND: 'MANDIOCA',
    POL: 'POLVILHO', GEL: 'GELATINA', SUC: 'SUCO', NECT: 'NECTAR', ENERG: 'ENERGETICO',
    PET: 'PET', LATA: 'LATA', LN: 'LONG NECK', ZERO: 'ZERO', DIET: 'DIET', LIGHT: 'LIGHT',
    ORIG: 'ORIGINAL', TRADIC: 'TRADICIONAL', GRANUL: 'GRANULADO', REFIN: 'REFINADO',
    CRIST: 'CRISTAL', ROSQ: 'ROSQUINHA', REC: 'RECHEADO', RECH: 'RECHEADO', MORT: 'MORTADELA',
    // mercearia
    PIP: 'PIPOCA', PIPOC: 'PIPOCA', MILH: 'MILHO', BAT: 'BATATA', PALH: 'PALHA', AMEND: 'AMENDOIM',
    FLOC: 'FLOCOS', FUB: 'FUBA', FERM: 'FERMENTO', BICARB: 'BICARBONATO', ADOC: 'ADOCANTE', ADOCANT: 'ADOCANTE',
    CAPUC: 'CAPUCCINO', SOLUV: 'SOLUVEL', DESCAF: 'DESCAFEINADO', TORR: 'TORRADO', MOID: 'MOIDO',
    PARB: 'PARBOILIZADO', PARBOIL: 'PARBOILIZADO', AGULH: 'AGULHINHA', CARIOC: 'CARIOCA', PRET: 'PRETO',
    MASC: 'MASCAVO', CONFEIT: 'CONFEITEIRO', GRANULAD: 'GRANULADO', CREM: 'CREME', BEB: 'BEBIDA',
    CONSERV: 'CONSERVA', AZEIT: 'AZEITONA', ERV: 'ERVILHA', SELET: 'SELETA', PALM: 'PALMITO',
    CATCH: 'CATCHUP', KETCH: 'KETCHUP', MOST: 'MOSTARDA', VINAG: 'VINAGRE', TEMPER: 'TEMPERO',
    CALD: 'CALDO', GAL: 'GALINHA', CARN: 'CARNE', LEGUM: 'LEGUMES', INST: 'INSTANTANEO',
    PARAF: 'PARAFUSO', PEN: 'PENNE', SEMOL: 'SEMOLA', OVO: 'OVOS', SARD: 'SARDINHA', CONC: 'CONCENTRADO',
    // doces e biscoitos
    BOMB: 'BOMBOM', CHOCOL: 'CHOCOLATE', CHICL: 'CHICLETE', BAL: 'BALA', PIRUL: 'PIRULITO', GOIAB: 'GOIABADA',
    WAF: 'WAFER', SALG: 'SALGADINHO', BISNAG: 'BISNAGUINHA', CRACK: 'CRACKER', AMANT: 'AMANTEIGADO',
    MAISEN: 'MAISENA', ROSQUIN: 'ROSQUINHA', SOBREM: 'SOBREMESA',
    // frios, laticínios e carnes
    MARGAR: 'MARGARINA', MANT: 'MANTEIGA', MANTEIG: 'MANTEIGA', QJ: 'QUEIJO', QJO: 'QUEIJO', QUEIJ: 'QUEIJO',
    PARM: 'PARMESAO', RAL: 'RALADO', FAT: 'FATIADO', BOV: 'BOVINA', SUIN: 'SUINA', COX: 'COXA',
    SOBRECOX: 'SOBRECOXA', SASS: 'SASSAMI', CALAB: 'CALABRESA', TOUC: 'TOUCINHO', DEF: 'DEFUMADO',
    HAMB: 'HAMBURGUER', NUGG: 'NUGGETS', EMP: 'EMPANADO', LAS: 'LASANHA', PIZ: 'PIZZA', SORV: 'SORVETE',
    PICOL: 'PICOLE', PETIT: 'PETIT SUISSE', BEBLACT: 'BEBIDA LACTEA', FERMENT: 'FERMENTADO', UHT: 'UHT',
    // bebidas
    REFRESC: 'REFRESCO', ISOT: 'ISOTONICO', VIN: 'VINHO', VODK: 'VODKA', AGUARD: 'AGUARDENTE', GUAR: 'GUARANA',
    CHAMP: 'CHAMPANHE', ESPUM: 'ESPUMANTE', TINT: 'TINTO', SUAV: 'SUAVE', GAS: 'GAS',
    // limpeza
    ALV: 'ALVEJANTE', LUSTR: 'LUSTRA', MOV: 'MOVEIS', LV: 'LAVA', LOUC: 'LOUCAS', ROUP: 'ROUPAS',
    INSET: 'INSETICIDA', REPEL: 'REPELENTE', DESENG: 'DESENGORDURANTE', SAC: 'SACO', LIX: 'LIXO',
    ESPONJ: 'ESPONJA', ESP: 'ESPONJA', ACO: 'ACO', ALUM: 'ALUMINIO', GUARD: 'GUARDANAPO', TOAL: 'TOALHA',
    FOSF: 'FOSFORO', ISQ: 'ISQUEIRO', CARV: 'CARVAO', VASS: 'VASSOURA', RODO: 'RODO', PREND: 'PREGADOR',
    // higiene
    DESOD: 'DESODORANTE', ANTITR: 'ANTITRANSPIRANTE', AER: 'AEROSOL', SHAMP: 'SHAMPOO', SH: 'SHAMPOO',
    CONDIC: 'CONDICIONADOR', ESC: 'ESCOVA', ENXAG: 'ENXAGUANTE', BUC: 'BUCAL', FRALD: 'FRALDA', LENC: 'LENCO',
    UMED: 'UMEDECIDO', HIDRAT: 'HIDRATANTE', PROT: 'PROTETOR', BARB: 'BARBEAR', APAR: 'APARELHO', ABSORV: 'ABSORVENTE',
    // pet e outros
    RAC: 'RACAO', CAES: 'CAES', GAT: 'GATO', ADUL: 'ADULTO', FILH: 'FILHOTE', DESC: 'DESCARTAVEL', DESCART: 'DESCARTAVEL',
    // hortifruti
    CEB: 'CEBOLA', ALH: 'ALHO', TOMAT: 'TOMATE', BATAT: 'BATATA', CENOUR: 'CENOURA', BANAN: 'BANANA',
    LARANJ: 'LARANJA', MARAC: 'MARACUJA'
  };
  // Expressões que ficam melhores com "de" (aplicadas depois de expandir as abreviações)
  const FRASES = [
    [/\bMILHO PIPOCA\b/g, 'MILHO DE PIPOCA'], [/\bOLEO (SOJA|GIRASSOL|MILHO|CANOLA)\b/g, 'OLEO DE $1'],
    [/\bFARINHA (TRIGO|MANDIOCA|MILHO|ROSCA)\b/g, 'FARINHA DE $1'], [/\b(MOLHO|EXTRATO|POLPA) TOMATE\b/g, '$1 DE TOMATE'],
    [/\bPAO (FORMA|QUEIJO|HOT DOG|HAMBURGUER)\b/g, 'PAO DE $1'], [/\b(AGUA|LEITE|DOCE|COCO) (COCO|LEITE)\b/g, '$1 DE $2'],
    [/\bCREME LEITE\b/g, 'CREME DE LEITE'], [/\b(ESPONJA|PALHA|LA) ACO\b/g, '$1 DE ACO'],
    [/\bSACO LIXO\b/g, 'SACO DE LIXO'], [/\bCALDO (GALINHA|CARNE|LEGUMES)\b/g, 'CALDO DE $1'],
    [/\bCREME DENTAL\b/g, 'CREME DENTAL'], [/\bPAPEL TOALHA\b/g, 'PAPEL TOALHA'],
    [/\bLEITE PO\b/g, 'LEITE PO'], [/\bPE MOLEQUE\b/g, 'PE DE MOLEQUE'], [/\bQUEIJO RALADO\b/g, 'QUEIJO RALADO'],
    [/\bFLOCOS MILHO\b/g, 'FLOCOS DE MILHO'], [/\bFUBA MILHO\b/g, 'FUBA DE MILHO'], [/\bSUCO PO\b/g, 'SUCO PO']
  ];
  // Palavras que não ajudam a identificar o produto
  const IGNORAR = new Set(['DE', 'DA', 'DO', 'DAS', 'DOS', 'E', 'C', 'COM', 'SEM', 'EM', 'P', 'PARA',
    'UN', 'UND', 'UNID', 'UNIDADE', 'PCT', 'PC', 'PCTE', 'PACOTE', 'CX', 'CXA', 'CAIXA', 'FD', 'FDO', 'FARDO',
    'EMB', 'EMBALAGEM', 'X', 'GF', 'GARRAFA', 'SC', 'SACO', 'BD', 'BDJ', 'BANDEJA', 'POTE', 'FR', 'FRASCO', 'TB', 'TUBO']);

  const semAcento = s => (s || '').toString().normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();

  /** Extrai peso/volume e converte para gramas ou mililitros: "5KG" → "5000G", "2L" → "2000ML" */
  function extrairMedida(s) {
    const re = /(\d+(?:[.,]\d+)?)\s*(KG|KGS|K|GRS|GR|G|LTS|LT|L|ML)\b/g;
    let m, medida = null;
    while ((m = re.exec(s))) {
      const v = parseFloat(m[1].replace(',', '.'));
      const u = m[2];
      if (!isFinite(v) || v <= 0) continue;
      if (/^K/.test(u)) medida = Math.round(v * 1000) + 'G';
      else if (/^G/.test(u)) medida = Math.round(v) + 'G';
      else if (u === 'ML') medida = Math.round(v) + 'ML';
      else medida = Math.round(v * 1000) + 'ML';
    }
    return medida;
  }

  /** Transforma um nome em "assinatura": palavras importantes, medida e quantidade por embalagem */
  const cache = new Map();
  function chave(nome) {
    const k0 = String(nome || '');
    if (cache.has(k0)) return cache.get(k0);
    if (cache.size > 5000) cache.clear();
    const r = chaveSemCache(k0);
    cache.set(k0, r);
    return r;
  }
  function chaveSemCache(nome) {
    let s = semAcento(nome).replace(/[^\w\s.,/]/g, ' ');
    const medida = extrairMedida(s);
    let pack = null;
    const mp = s.match(/\b(\d{1,3})\s*X\s*\d/) || s.match(/\b(?:C\/|CX|FD|PCT)\s*(\d{1,3})\b/);
    if (mp) pack = Number(mp[1]);
    // remove medidas e packs do texto antes de separar as palavras
    s = s.replace(/\d+(?:[.,]\d+)?\s*(KG|KGS|K|GRS|GR|G|LTS|LT|L|ML)\b/g, ' ')
         .replace(/\b\d{1,3}\s*X\b/g, ' ').replace(/\bC\/\s*\d+/g, ' ');
    const tokens = [];
    s.split(/[\s.,/]+/).forEach(t => {
      if (!t) return;
      if (/^\d{6,}$/.test(t)) return; // códigos
      // erros típicos de leitura de foto: 0 no lugar de O, 1 no lugar de I
      if (/[A-Z]/.test(t) && /\d/.test(t) && !ABREV[t] && t.replace(/\d/g, '').length >= 2) t = t.replace(/0/g, 'O').replace(/1/g, 'I');
      const exp = ABREV[t];
      (exp ? exp.split(' ') : [t]).forEach(x => {
        if (IGNORAR.has(x)) return;
        if (x.length === 1 && !/\d/.test(x)) return;
        tokens.push(x);
      });
    });
    return { tokens, medida, pack };
  }

  function levenshtein(a, b) {
    if (a === b) return 0;
    const v = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      let ant = v[0]; v[0] = i;
      for (let j = 1; j <= b.length; j++) {
        const tmp = v[j];
        v[j] = Math.min(v[j] + 1, v[j - 1] + 1, ant + (a[i - 1] === b[j - 1] ? 0 : 1));
        ant = tmp;
      }
    }
    return v[b.length];
  }

  function simPalavra(x, y) {
    if (x === y) return 1;
    const nx = /^\d+$/.test(x), ny = /^\d+$/.test(y);
    if (nx || ny) return 0; // números diferentes = produtos diferentes
    if (Math.min(x.length, y.length) >= 3 && (x.startsWith(y) || y.startsWith(x))) return 0.85; // abreviação
    if (Math.min(x.length, y.length) < 4) return 0;
    const r = 1 - levenshtein(x, y) / Math.max(x.length, y.length);
    return r >= 0.78 ? r : 0; // tolera erro de leitura (OCR)
  }

  /** 0 a 1: o quanto dois nomes parecem ser o mesmo produto */
  function similaridade(a, b) {
    if (typeof a === 'string') a = chave(a);
    if (typeof b === 'string') b = chave(b);
    if (!a.tokens.length || !b.tokens.length) return 0;
    const melhor = (t, lista) => lista.reduce((m, u) => Math.max(m, simPalavra(t, u)), 0);
    const ma = a.tokens.map(t => melhor(t, b.tokens)), mb = b.tokens.map(t => melhor(t, a.tokens));
    let dice = (ma.reduce((x, y) => x + y, 0) + mb.reduce((x, y) => x + y, 0)) / (a.tokens.length + b.tokens.length);
    if (a.tokens.join('') === b.tokens.join('')) dice = 1; // "KI CALDO" = "KICALDO"
    // Palavra sobrando dos DOIS lados = troca de marca/sabor (Tio João x Camil): outro produto
    else if (ma.some(v => v === 0) && mb.some(v => v === 0)) dice *= 0.6;
    // Tamanho diferente (1kg x 5kg, 350ml x 2L) ou embalagem diferente = outro produto
    if ((a.medida && b.medida && a.medida !== b.medida) || (a.pack && b.pack && a.pack !== b.pack)) return Math.min(dice, 1) * 0.3;
    const bonus = a.medida && b.medida ? 0.15 : (a.medida || b.medida ? 0.05 : 0.1);
    return Math.min(1, dice * 0.85 + bonus);
  }

  /** Valida código de barras EAN-8/12/13/14 pelo dígito verificador */
  function gtinValido(cod) {
    cod = String(cod || '').replace(/\D/g, '');
    if (![8, 12, 13, 14].includes(cod.length) || /^0+$/.test(cod)) return false;
    const d = cod.split('').map(Number); const dv = d.pop();
    const soma = d.reverse().reduce((s, n, i) => s + n * (i % 2 === 0 ? 3 : 1), 0);
    return (10 - (soma % 10)) % 10 === dv;
  }

  // Acentos de palavras comuns (as notas costumam vir sem acento)
  const ACENTOS = {
    NESTLE: 'Nestlé', PANCO: 'Panco', FUBA: 'Fubá', ADOCANTE: 'Adoçante', SOLUVEL: 'Solúvel', PARMESAO: 'Parmesão', SUINA: 'Suína', MOIDO: 'Moído',
    MOIDA: 'Moída', ALUMINIO: 'Alumínio', LENCO: 'Lenço', MOVEIS: 'Móveis', LOUCAS: 'Louças', FOSFORO: 'Fósforo',
    CARVAO: 'Carvão', ISOTONICO: 'Isotônico', RACAO: 'Ração', CAES: 'Cães', PICOLE: 'Picolé', HAMBURGUER: 'Hambúrguer',
    ACO: 'Aço', FLOCAO: 'Flocão', CAPUCCINO: 'Cappuccino', PATE: 'Patê', BEBE: 'Bebê', DESCARTAVEL: 'Descartável',
    MARACUJA: 'Maracujá', GUARANA: 'Guaraná', INSTANTANEO: 'Instantâneo', SEMOLA: 'Sêmola', GAS: 'Gás',
    LACTEO: 'Lácteo', MUCARELA: 'Muçarela', AGUARDENTE: 'Aguardente', CHAMPANHE: 'Champanhe', PE: 'Pé',
    JOAO: 'João', FEIJAO: 'Feijão', ACUCAR: 'Açúcar', CAFE: 'Café', OLEO: 'Óleo', SABAO: 'Sabão',
    MACARRAO: 'Macarrão', PAO: 'Pão', LIMAO: 'Limão', MAMAO: 'Mamão', REQUEIJAO: 'Requeijão', PILAO: 'Pilão',
    HIGIENICO: 'Higiênico', AGUA: 'Água', CHA: 'Chá', LINGUICA: 'Linguiça', FECULA: 'Fécula', ALCOOL: 'Álcool',
    PESSEGO: 'Pêssego', MACA: 'Maçã', ACAI: 'Açaí', MELAO: 'Melão', CAMARAO: 'Camarão', SALMAO: 'Salmão',
    PURE: 'Purê', PE: 'Pé', LAMPADA: 'Lâmpada', ESPONJA: 'Esponja', SABAOEMPO: 'Sabão em pó',
    GRAOS: 'Grãos', GRAO: 'Grão', FILE: 'Filé', CONTRAFILE: 'Contrafilé', COXAO: 'Coxão', LAGARTO: 'Lagarto',
    MUCARELA: 'Muçarela', MUSSARELA: 'Muçarela', PRATO: 'Prato', TEMPERO: 'Tempero', ENERGETICO: 'Energético',
    NECTAR: 'Néctar', GELEIA: 'Geleia', ACHOCOLATADO: 'Achocolatado', SAO: 'São', SALGADINHO: 'Salgadinho',
    AMENDOIM: 'Amendoim', PAPEL: 'Papel', TOALHA: 'Toalha', MAIONESE: 'Maionese', VINAGRE: 'Vinagre',
    ORGANICO: 'Orgânico', ACUCARADO: 'Açucarado', FRANCES: 'Francês', LEITE: 'Leite', CONDENSADO: 'Condensado',
    TRADICIONAL: 'Tradicional', LIQUIDO: 'Líquido', CONCENTRADO: 'Concentrado', GRATIS: 'Grátis', LIMPEZA: 'Limpeza', ALCOOLICO: 'Alcoólico', CACHACA: 'Cachaça', SANITARIA: 'Sanitária', LACTEA: 'Láctea',
    TRIANGULO: 'Triângulo', VEJA: 'Veja', PO: 'em Pó', UNIAO: 'União', YPE: 'Ypê', MOCA: 'Moça', PAES: 'Pães', LIMOES: 'Limões', FEIJOES: 'Feijões', COCO: 'Coco'
  };
  const MINUSC = new Set(['DE', 'DA', 'DO', 'DAS', 'DOS', 'E', 'COM', 'SEM', 'EM', 'PARA']);

  /** "ARROZ TIO JOAO T1 5KG" → "Arroz Tio João Tipo 1 5kg". Nomes já digitados normalmente não mudam. */
  function nomeAmigavel(nome) {
    nome = String(nome || '').trim().replace(/\s+/g, ' ');
    // ignora medidas como "5Kg" / "1X5Kg" ao decidir se o nome veio todo em maiúsculas (da nota)
    const letras = nome.replace(/\d+(?:[.,]\d+)?\s*(?:x\s*\d+(?:[.,]\d+)?\s*)?(?:kgs?|grs?|g|mls?|lts?|l|und?|unid)\b/gi, '').replace(/[^A-Za-zÀ-ÿ]/g, '');
    if (!letras || letras !== letras.toUpperCase()) return nome; // já tem minúsculas: foi escrito à mão
    const sa = semAcento(nome)
      .replace(/([A-Z])\.(?=[A-Z])/g, '$1 ')          // "ACHOC.PO" → "ACHOC PO"
      .replace(/\b1\s*X\s*(?=\d)/g, '')               // "1X370G" → "370G" (embalagem com 1)
      .replace(/\bM\s*\.?\s*USO\b/g, 'MULTIUSO')
      .replace(/(\d)\s+(KGS?|GRS?|G|ML|LTS?|L)\b/g, '$1$2'); // "15 GR" → "15GR"
    // 1º expande abreviações (só palavras; medidas ficam como estão) e aplica as expressões com "de"
    let exp1 = sa.replace(/\bC\/A\b/g, 'COM ABAS').split(' ').map(t => {
      const limpo = /^[A-Z]{2,}\.$/.test(t) ? t.slice(0, -1) : t;
      return /^[A-Z][A-Z0-9]*$/.test(limpo) && ABREV[limpo] && !['PET', 'LATA', 'ZERO', 'DIET', 'LIGHT', 'UHT'].includes(limpo) ? ABREV[limpo] : limpo;
    }).join(' ');
    FRASES.forEach(([re, troca]) => { exp1 = exp1.replace(re, troca); });
    const out = [];
    exp1.split(' ').forEach((t, i) => {
      if (/^[A-Z]{2,}\.$/.test(t)) t = t.slice(0, -1); // "NOR." → "NOR"
      const un = t.match(/^(\d+)(UND|UNID|UN)$/);
      if (un) { out.push(un[1] + ' un'); return; }
      // medidas: 5KG → 5kg, 2000ML → 2L, 500GR → 500g
      const m = t.match(/^(\d+(?:[.,]\d+)?)(KG|KGS|K|GRS|GR|G|LTS|LT|L|ML)$/);
      if (m) {
        let v = m[1], u = m[2];
        if (u === 'ML' && parseFloat(v) >= 1000) { v = String(parseFloat(v) / 1000).replace('.', ','); u = 'L'; }
        u = /^K/.test(u) ? 'kg' : /^G/.test(u) ? 'g' : u === 'ML' ? 'ml' : 'L';
        out.push(v + u); return;
      }
      if (/^\d+X\d/.test(t)) { out.push(t.replace('X', 'x').toLowerCase().replace(/(\d)l$/, '$1L')); return; }
      [t].forEach(w => {
        if (ACENTOS[w]) out.push(ACENTOS[w]);
        else if (i > 0 && MINUSC.has(w)) out.push(w.toLowerCase());
        else if (/^(KG|G|GR|ML|L|LT|UN)$/.test(w)) out.push(w === 'L' || w === 'LT' ? 'L' : w.toLowerCase());
        else if (/\d/.test(w) || w.length <= 2 && !/^[AEIOU]$/.test(w)) out.push(w); // códigos/siglas
        else out.push(w.toLowerCase().replace(/(^|-)([a-z])/g, (x, h, c) => h + c.toUpperCase()));
      });
    });
    return out.join(' ').replace(/\bC\//g, 'c/');
  }

  global.Reconhecer = { chave, similaridade, gtinValido, extrairMedida, nomeAmigavel };
})(typeof window !== 'undefined' ? window : globalThis);
