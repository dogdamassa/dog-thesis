#!/usr/bin/env node
/* DOG ARMY. Generates the Bitcoin & $DOG Calculator pages from one template
   (clean, white, standalone: no site nav or styles.css; DOG ARMY only in the
   footer):
     calculator.html  -> /calculator  (EN, default currency USD)
     calculadora.html -> /calculadora (PT-BR, default currency BRL)
   Both are static HTML on purpose: search engines read the full text, the
   currency names and the FAQ without running JavaScript. The live numbers are
   filled by /dog-calculator.js (Kraken WebSocket + REST, daily FX rates).

   Usage: node scripts/dog-calculator-pages.js
   Edit the copy here, never in the generated .html files. */

var fs = require('fs');
var path = require('path');
var ROOT = path.resolve(__dirname, '..');

var REFERRAL = 'https://invite.kraken.com/JDNW/6do5ff0m';
var ORIGIN = 'https://dogarmy.space';

/* ISO currencies quoted by the FX feed (open.er-api.com, 2026-12-10), minus
   units nobody pays with or that were withdrawn: XDR (IMF SDR), CLF (Chilean
   accounting unit), CNH (offshore yuan, CNY is listed), HRK (Croatia uses the
   euro since 2023), SLL (replaced by SLE), ZWL (replaced by ZWG), ANG
   (replaced by XCG). 159 currencies. */
var CODES = ('AED AFN ALL AMD AOA ARS AUD AWG AZN BAM BBD BDT BGN BHD BIF BMD BND BOB BRL BSD BTN BWP BYN BZD ' +
  'CAD CDF CHF CLP CNY COP CRC CUP CVE CZK DJF DKK DOP DZD EGP ERN ETB EUR FJD FKP FOK GBP GEL GGP GHS GIP ' +
  'GMD GNF GTQ GYD HKD HNL HTG HUF IDR ILS IMP INR IQD IRR ISK JEP JMD JOD JPY KES KGS KHR KID KMF KRW KWD ' +
  'KYD KZT LAK LBP LKR LRD LSL LYD MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MYR MZN NAD NGN NIO NOK ' +
  'NPR NZD OMR PAB PEN PGK PHP PKR PLN PYG QAR RON RSD RUB RWF SAR SBD SCR SDG SEK SGD SHP SLE SOS SRD SSP ' +
  'STN SYP SZL THB TJS TMT TND TOP TRY TTD TVD TWD TZS UAH UGX USD UYU UZS VES VND VUV WST XAF XCD XCG XOF ' +
  'XPF YER ZAR ZMW ZWG').split(' ');

/* local currencies Intl has no name for */
var EXTRA_NAMES = {
  en: { FOK: 'Faroese Króna', GGP: 'Guernsey Pound', IMP: 'Manx Pound', JEP: 'Jersey Pound', KID: 'Kiribati Dollar', TVD: 'Tuvaluan Dollar' },
  pt: { FOK: 'Coroa feroesa', GGP: 'Libra de Guernsey', IMP: 'Libra manesa', JEP: 'Libra de Jersey', KID: 'Dólar de Kiribati', TVD: 'Dólar tuvaluano' }
};

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function strip(html) { return String(html).replace(/<[^>]+>/g, ''); }

var EN = {
  code: 'en', htmlLang: 'en', locale: 'en-US', ogLocale: 'en_US', file: 'calculator.html',
  url: ORIGIN + '/calculator', defCur: 'USD', og: '/public/og-calculator-en.png',
  title: 'Bitcoin & $DOG Calculator · BTC, sats and DOG to USD, live',
  desc: 'Convert bitcoin, sats and $DOG (DOG•GO•TO•THE•MOON) into 159 currencies, including US dollars, euros and Brazilian reais, at Kraken’s live BTC/USD and DOG/USD prices. Free, no sign-up.',
  ogTitle: 'Bitcoin & $DOG Calculator · live Kraken prices',
  ogDesc: 'BTC, sats and $DOG in 159 currencies, including dollars, euros and reais, at Kraken’s live prices.',
  ogAlt: 'Bitcoin & $DOG Calculator: BTC, sats and DOG in 159 currencies, including USD, EUR and BRL, at live Kraken prices.',
  appName: 'Bitcoin & $DOG Calculator',
  h1: 'Bitcoin &amp; <span>$DOG</span> Calculator',
  tag: 'BTC, sats and DOG in 159 currencies, live from Kraken.',
  liveLbl: '1 DOG =',
  connecting: 'Connecting to Kraken…',
  langName: 'English',
  heroUnits: 'USD SATS EUR',
  form: {
    have: 'Amount',
    asset: 'Coin to convert',
    worth: 'Worth',
    cur: 'Currency',
    quick: 'Quick amounts',
    amounts: {
      DOG: [['100000', '100K'], ['1000000', '1M'], ['10000000', '10M'], ['100000000', '100M'], ['1000000000', '1B']],
      BTC: [['0.001', '0.001'], ['0.01', '0.01'], ['0.1', '0.1'], ['0.5', '0.5'], ['1', '1']],
      SATS: [['1000', '1K'], ['10000', '10K'], ['100000', '100K'], ['1000000', '1M'], ['10000000', '10M']]
    },
    quickCur: 'USD EUR BRL SATS BTC DOG',
    hint: 'Shortcuts work: 500k, 2m, 1b.',
    share: 'Copy link',
    groupBtc: 'Bitcoin and $DOG',
    groupPop: 'Popular',
    groupAll: 'Every currency (A–Z)',
    sats: 'Sats (satoshis)',
    btc: 'Bitcoin (BTC)',
    dog: '$DOG (DOG•GO•TO•THE•MOON)'
  },
  mk: {
    h2: 'The DOG/USD market on Kraken',
    lead: 'Every figure below comes from Kraken’s public tickers (DOG/USD and BTC/USD). Market cap is price × 100B DOG; the EUR line uses the daily exchange rate. No averaging across exchanges.',
    last: 'Last trade', bid: 'Best bid', ask: 'Best ask', spread: 'Spread',
    chg: '24h change', high: '24h high', low: '24h low', vol: '24h volume',
    mcap: 'Market cap', mcapNote: 'price × 100B DOG',
    btc: 'BTC/USD on Kraken', upd: 'Last update'
  },
  kr: {
    src: 'Prices: Kraken’s DOG/USD and BTC/USD markets, live.',
    join: 'Open a Kraken account',
    disc: 'DOG DA MASSA’s referral link: Kraken may reward DOG DA MASSA for sign-ups through it. No bonus is promised here; Kraken’s own terms apply. Not a recommendation to buy or sell.'
  },
  tb: {
    h2: 'Bitcoin and $DOG in 159 currencies',
    lead: '1 DOG, 1 BTC and the amount in the calculator, in 159 currencies, plus sats. Tap or click a row to load it into the calculator.',
    search: 'Search a currency or code (e.g. euro, INR)',
    cName: 'Currency', c1: '1 DOG', c2: '1 BTC', cAmt: 'Your amount',
    more: 'Show all 159 currencies', less: 'Show fewer', none: 'No currency matches this search.'
  },
  me: {
    h2: 'Where every number comes from',
    lead: 'Don’t trust. Verify. Every number on this page comes from a public source and a formula you can rerun.',
    items: [
      ['$DOG price', 'The last trade on Kraken’s DOG/USD market, streamed live over Kraken’s public WebSocket. If the stream drops, the page reads Kraken’s public REST ticker every 15 seconds.'],
      ['Bitcoin price', 'The last trade on Kraken’s BTC/USD market, from the same live feed. 1 BTC = 100,000,000 sats.'],
      ['Sats per DOG', 'DOG/USD ÷ BTC/USD × 100,000,000, both from Kraken. One sat is 0.00000001 BTC.'],
      ['Other currencies', 'DOG/USD or BTC/USD × the dollar exchange rate of that currency (ExchangeRate-API, refreshed once a day). For anything other than the dollar this is a conversion, not a quote from a market in that currency.'],
      ['Market value', 'Price × 100,000,000,000 DOG, the full supply of the Rune.']
    ],
    src: 'Check it yourself:'
  },
  faqH: 'Questions people ask',
  faq: [
    ['How much is 1 DOG worth in US dollars?',
      'The calculator at the top of this page shows it live: it is the last DOG/USD trade on Kraken, and it moves with every new trade.',
      'now:USD'],
    ['How much is 1 bitcoin worth in US dollars?',
      'The calculator shows it live too: the last BTC/USD trade on Kraken. Pick BTC next to the amount to convert any amount of bitcoin.',
      'btc:USD'],
    ['How many sats is 1 DOG?',
      'Sats per DOG = DOG/USD ÷ BTC/USD × 100,000,000, with both prices from Kraken. One sat is 0.00000001 BTC.',
      'now:SATS'],
    ['How many sats are in 1 bitcoin?',
      '100,000,000. One sat (satoshi) is 0.00000001 BTC, the smallest unit of bitcoin. Pick SATS next to the amount to convert sats to dollars or any other currency.'],
    ['How much is 1 million DOG worth?',
      'Type any amount in the calculator. Shortcuts work too: 500k, 1m, 2.5m, 1b.',
      'mil:USD'],
    ['Where do the prices come from?',
      'From Kraken’s public market data: the DOG/USD and BTC/USD tickers over WebSocket, with Kraken’s REST ticker as a fallback. No aggregator sits in between.'],
    ['Which currencies does the calculator cover?',
      '159 currencies, plus BTC, sats and DOG. Currencies other than the dollar are converted with daily exchange rates from ExchangeRate-API.'],
    ['What is $DOG?',
      'DOG•GO•TO•THE•MOON is Rune #3 on Bitcoin (Rune ID 840000:3): 100 billion supply, fair launch, airdropped to Runestone holders, no team allocation. <a href="/what-is-dog-bitcoin">What is DOG on Bitcoin?</a>'],
    ['Why Kraken?',
      'Kraken publishes its DOG/USD and BTC/USD market data through a free public API, live, with no key. Anyone can open the same feed and check every number here. This page is not a recommendation to buy or sell.']
  ],
  live: { now: 'Right now:', mil: 'Right now, 1,000,000 DOG =' },
  foot: {
    about: 'Open research and tools on DOG•GO•TO•THE•MOON, Bitcoin’s Rune #3.',
    home: 'DOG ARMY home',
    links: [['/', 'Home'], ['/what-is-dog-bitcoin', 'What is $DOG?'], ['/dogscan', 'DogScan'], ['/noticias', 'News'], ['https://github.com/dogdamassa/dog-thesis', 'GitHub']],
    src: 'Prices: <a href="https://docs.kraken.com/api/" target="_blank" rel="noopener">Kraken public API</a>. Exchange rates: <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener">Rates By Exchange Rate API</a>.',
    disc: 'Prices are read live from Kraken and can lag or differ from other venues. This is a calculator, not financial advice, not a buy or sell recommendation and not a price promise.'
  },
  crumbHome: 'DOG ARMY'
};

var PT = {
  code: 'pt', htmlLang: 'pt-BR', locale: 'pt-BR', ogLocale: 'pt_BR', file: 'calculadora.html',
  url: ORIGIN + '/calculadora', defCur: 'BRL', og: '/public/og-calculator-pt.png',
  title: 'Calculadora Bitcoin e $DOG · BTC, sats e DOG em reais ao vivo',
  desc: 'Quanto vale seu bitcoin, seus sats e seu $DOG agora? Converta BTC, sats e DOG•GO•TO•THE•MOON em 159 moedas, entre elas real, dólar e euro, com os preços ao vivo da Kraken. Grátis, sem cadastro.',
  ogTitle: 'Calculadora Bitcoin e $DOG · preços ao vivo da Kraken',
  ogDesc: 'BTC, sats e $DOG em 159 moedas, entre elas real, dólar e euro, com os preços ao vivo da Kraken.',
  ogAlt: 'Calculadora Bitcoin e $DOG: BTC, sats e DOG em 159 moedas, entre elas real, dólar e euro, com os preços ao vivo da Kraken.',
  appName: 'Calculadora Bitcoin e $DOG',
  h1: 'Calculadora Bitcoin e <span>$DOG</span>',
  tag: 'BTC, sats e DOG em 159 moedas, ao vivo pela Kraken.',
  liveLbl: '1 DOG =',
  connecting: 'Conectando à Kraken…',
  langName: 'Português',
  heroUnits: 'BRL USD SATS',
  form: {
    have: 'Quantidade',
    asset: 'Moeda a converter',
    worth: 'Vale',
    cur: 'Moeda',
    quick: 'Valores rápidos',
    amounts: {
      DOG: [['100000', '100 mil'], ['1000000', '1 mi'], ['10000000', '10 mi'], ['100000000', '100 mi'], ['1000000000', '1 bi']],
      BTC: [['0.001', '0,001'], ['0.01', '0,01'], ['0.1', '0,1'], ['0.5', '0,5'], ['1', '1']],
      SATS: [['1000', '1 mil'], ['10000', '10 mil'], ['100000', '100 mil'], ['1000000', '1 mi'], ['10000000', '10 mi']]
    },
    quickCur: 'BRL USD EUR SATS BTC DOG',
    hint: 'Atalhos valem: 500k, 2mi, 1bi.',
    share: 'Copiar link',
    groupBtc: 'Bitcoin e $DOG',
    groupPop: 'Mais usadas',
    groupAll: 'Todas as moedas (A–Z)',
    sats: 'Sats (satoshis)',
    btc: 'Bitcoin (BTC)',
    dog: '$DOG (DOG•GO•TO•THE•MOON)'
  },
  mk: {
    h2: 'O mercado DOG/USD na Kraken',
    lead: 'Cada número abaixo vem dos tickers públicos da Kraken (DOG/USD e BTC/USD). O valor de mercado é preço × 100 bi DOG; a linha em reais usa o câmbio do dia. Nada é média de corretoras.',
    last: 'Último negócio', bid: 'Melhor compra', ask: 'Melhor venda', spread: 'Spread',
    chg: 'Variação 24h', high: 'Máxima 24h', low: 'Mínima 24h', vol: 'Volume 24h',
    mcap: 'Valor de mercado', mcapNote: 'preço × 100 bi DOG',
    btc: 'BTC/USD na Kraken', upd: 'Atualizado'
  },
  kr: {
    src: 'Preços: mercados DOG/USD e BTC/USD da Kraken, ao vivo.',
    join: 'Abrir conta na Kraken',
    disc: 'Link de indicação do DOG DA MASSA: a Kraken pode recompensar o DOG DA MASSA por cadastros. Nenhum bônus é prometido aqui; valem os termos da própria Kraken. Não é recomendação de compra ou venda.'
  },
  tb: {
    h2: 'Bitcoin e $DOG em 159 moedas',
    lead: '1 DOG, 1 BTC e a quantidade da calculadora em 159 moedas, mais sats. Toque ou clique numa linha para levar a moeda para a calculadora.',
    search: 'Busque uma moeda ou código (ex.: euro, ARS)',
    cName: 'Moeda', c1: '1 DOG', c2: '1 BTC', cAmt: 'Sua quantidade',
    more: 'Ver as 159 moedas', less: 'Ver menos', none: 'Nenhuma moeda encontrada.'
  },
  me: {
    h2: 'De onde vem cada número',
    lead: 'Don’t trust. Verify. Cada número desta página vem de uma fonte pública e de uma fórmula que você pode refazer.',
    items: [
      ['Preço do $DOG', 'O último negócio do mercado DOG/USD da Kraken, transmitido ao vivo pelo WebSocket público da Kraken. Se a transmissão cair, a página lê o ticker REST público da Kraken a cada 15 segundos.'],
      ['Preço do bitcoin', 'O último negócio do mercado BTC/USD da Kraken, no mesmo feed ao vivo. 1 BTC = 100.000.000 sats.'],
      ['Sats por DOG', 'DOG/USD ÷ BTC/USD × 100.000.000, os dois preços da Kraken. Um sat é 0,00000001 BTC.'],
      ['Outras moedas', 'DOG/USD ou BTC/USD × a cotação do dólar naquela moeda (ExchangeRate-API, atualizada uma vez por dia). Para qualquer moeda que não seja o dólar, é uma conversão, não a cotação de um mercado naquela moeda.'],
      ['Valor de mercado', 'Preço × 100.000.000.000 DOG, o supply inteiro da Rune.']
    ],
    src: 'Confira você mesmo:'
  },
  faqH: 'Perguntas que todo mundo faz',
  faq: [
    ['Quanto vale 1 DOG em reais?',
      'A calculadora no topo desta página mostra ao vivo: é o último negócio do DOG/USD na Kraken convertido pelo câmbio do dia, e muda a cada novo negócio.',
      'now:BRL'],
    ['Quanto vale 1 bitcoin em reais?',
      'A calculadora também mostra ao vivo: é o último negócio do BTC/USD na Kraken convertido pelo câmbio do dia. Escolha BTC ao lado da quantidade para converter qualquer quantidade de bitcoin.',
      'btc:BRL'],
    ['Quantos sats vale 1 DOG?',
      'Sats por DOG = DOG/USD ÷ BTC/USD × 100.000.000, com os dois preços da Kraken. Um sat é 0,00000001 BTC.',
      'now:SATS'],
    ['Quantos sats tem 1 bitcoin?',
      '100.000.000. Um sat (satoshi) é 0,00000001 BTC, a menor unidade do bitcoin. Escolha SATS ao lado da quantidade para converter sats em reais ou em qualquer outra moeda.'],
    ['Quanto vale 1 milhão de DOG?',
      'Digite qualquer quantidade na calculadora. Atalhos também funcionam: 500k, 1mi, 2,5mi, 1bi.',
      'mil:BRL'],
    ['De onde vêm os preços?',
      'Dos dados públicos de mercado da Kraken: os tickers DOG/USD e BTC/USD pelo WebSocket, com o ticker REST da Kraken de reserva. Nenhum agregador no meio.'],
    ['Quais moedas a calculadora cobre?',
      '159 moedas, mais BTC, sats e DOG. Todas, menos o dólar, são convertidas pelo câmbio diário da ExchangeRate-API.'],
    ['O que é o $DOG?',
      'DOG•GO•TO•THE•MOON é a Rune #3 do Bitcoin (Rune ID 840000:3): supply de 100 bilhões, lançamento justo, airdrop para quem tinha Runestone, sem reserva de equipe. <a href="/what-is-dog-bitcoin">What is DOG on Bitcoin? (em inglês)</a>'],
    ['Por que a Kraken?',
      'A Kraken publica os dados de mercado do DOG/USD e do BTC/USD numa API pública e gratuita, ao vivo, sem chave. Qualquer um abre o mesmo feed e confere cada número daqui. Esta página não é recomendação de compra ou venda.']
  ],
  live: { now: 'Agora:', mil: 'Agora, 1.000.000 DOG =' },
  foot: {
    about: 'Pesquisa aberta e ferramentas sobre o DOG•GO•TO•THE•MOON, a Rune #3 do Bitcoin.',
    home: 'Home do DOG ARMY',
    links: [['/', 'Início'], ['/#radar', 'Radar'], ['/dogscan', 'DogScan'], ['/noticias', 'Notícias'], ['https://github.com/dogdamassa/dog-thesis', 'GitHub']],
    src: 'Preços: <a href="https://docs.kraken.com/api/" target="_blank" rel="noopener">API pública da Kraken</a>. Câmbio: <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener">Rates By Exchange Rate API</a>.',
    disc: 'Os preços são lidos ao vivo da Kraken e podem atrasar ou diferir de outras corretoras. Isto é uma calculadora: não é conselho financeiro, não é recomendação de compra ou venda e não é promessa de preço.'
  },
  crumbHome: 'DOG ARMY'
};

var POPULAR = {
  en: 'USD EUR GBP JPY CNY INR KRW BRL CAD AUD CHF TRY MXN NGN PHP IDR VND ZAR AED HKD SGD ARS'.split(' '),
  pt: 'BRL USD EUR GBP ARS MXN CLP COP PEN UYU PYG BOB AOA MZN CVE JPY CNY INR KRW CAD AUD CHF TRY'.split(' ')
};
var SHOWN_ROWS = 12;

function currencyNames(L) {
  var dn = new Intl.DisplayNames([L.locale], { type: 'currency' });
  var out = {};
  CODES.forEach(function (c) {
    var n = EXTRA_NAMES[L.code][c] || dn.of(c);
    out[c] = n.charAt(0).toUpperCase() + n.slice(1);
  });
  return out;
}

function jsonLd(L) {
  var graph = [
    {
      '@type': 'WebApplication',
      '@id': L.url + '#app',
      name: L.appName,
      url: L.url,
      description: L.desc,
      inLanguage: L.htmlLang,
      applicationCategory: 'FinanceApplication',
      operatingSystem: 'Any',
      browserRequirements: 'Requires JavaScript',
      isAccessibleForFree: true,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      about: [
        {
          '@type': 'Thing',
          name: 'DOG•GO•TO•THE•MOON',
          alternateName: ['$DOG', 'DOG', 'Rune #3', 'Rune 840000:3'],
          url: ORIGIN + '/what-is-dog-bitcoin'
        },
        { '@type': 'Thing', name: 'Bitcoin', alternateName: ['BTC', 'sats', 'satoshi'] }
      ],
      publisher: { '@type': 'Organization', name: 'DOG ARMY', url: ORIGIN + '/' }
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: L.crumbHome, item: ORIGIN + '/' },
        { '@type': 'ListItem', position: 2, name: L.appName, item: L.url }
      ]
    },
    {
      '@type': 'FAQPage',
      inLanguage: L.htmlLang,
      mainEntity: L.faq.map(function (q) {
        return { '@type': 'Question', name: q[0], acceptedAnswer: { '@type': 'Answer', text: strip(q[1]) } };
      })
    }
  ];
  /* "</" can never appear inside the JSON block */
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }, null, 1).replace(/<\//g, '<\\/');
}

function curOption(code, names, L) {
  return '<option value="' + code + '">' + code + ' · ' + esc(names[code]) + '</option>';
}

function btcImg(size) {
  return '<img class="cx-btc" src="/public/bitcoin-logo.svg" alt="" width="' + size + '" height="' + size + '">';
}
/* a hero figure; sats get the Bitcoin logo */
function heroUnit(id, u) {
  return '<span class="cx-u">' + (u === 'SATS' ? btcImg(16) : '') + '<span id="' + id + '" data-u="' + u + '">—</span></span>';
}

function page(L, OTHER) {
  var names = currencyNames(L);
  var pop = POPULAR[L.code];
  var rest = CODES.filter(function (c) { return pop.indexOf(c) < 0; })
    .sort(function (a, b) { return names[a].localeCompare(names[b], L.locale); });
  var f = L.form;

  var selectHtml =
    '<optgroup label="' + esc(f.groupBtc) + '"><option value="SATS">SATS · ' + esc(f.sats) + '</option><option value="BTC">BTC · ' + esc(f.btc) + '</option><option value="DOG">DOG · ' + esc(f.dog) + '</option></optgroup>\n' +
    '<optgroup label="' + esc(f.groupPop) + '">' + pop.map(function (c) { return curOption(c, names, L); }).join('') + '</optgroup>\n' +
    '<optgroup label="' + esc(f.groupAll) + '">' + CODES.slice().sort(function (a, b) { return names[a].localeCompare(names[b], L.locale); })
      .map(function (c) { return curOption(c, names, L); }).join('') + '</optgroup>';

  var rowList = ['SATS', 'BTC'].concat(pop, rest);
  var rows = rowList.map(function (c, i) {
    var nm = c === 'SATS' ? f.sats : (c === 'BTC' ? f.btc : names[c]);
    return '<tr data-c="' + c + '"' + (i >= SHOWN_ROWS ? ' class="cx-more"' : '') + '><th scope="row"><button type="button" class="cx-pick" data-c="' + c +
      '">' + (c === 'SATS' || c === 'BTC' ? btcImg(16) : '') + '<span class="cx-cn">' + esc(nm) + '</span> <span class="cx-cc">' + c + '</span></button></th><td class="cx-v1">—</td><td class="cx-vb">—</td><td class="cx-va">—</td></tr>';
  }).join('\n');

  var amountGroups = ['DOG', 'BTC', 'SATS'].map(function (A) {
    return '<div class="cx-chips cx-amts" data-for="' + A + '" role="group" aria-label="' + esc(f.quick) + ' (' + A + ')">' +
      f.amounts[A].map(function (a) {
        return '<button type="button" class="cx-chip" data-amount="' + a[0] + '">' + esc(a[1]) + '</button>';
      }).join('') + '</div>';
  }).join('\n      ');
  var curChips = f.quickCur.split(' ').map(function (c) {
    return '<button type="button" class="cx-chip cx-chip-cur" data-cur="' + c + '">' + c + '</button>';
  }).join('');

  var mk = L.mk;
  function stat(id, label, note, unit) {
    return '<div class="cx-stat"><dt>' + esc(label) + (note ? ' <em>' + esc(note) + '</em>' : '') + '</dt><dd id="' + id + '"' +
      (unit ? ' data-u="' + unit + '"' : '') + '>—</dd></div>';
  }
  var mcap2 = L.code === 'pt' ? 'BRL' : 'EUR';

  var faqHtml = L.faq.map(function (q, i) {
    var live = '';
    if (q[2]) {
      var p = q[2].split(':');
      live = ' <span class="cx-faq-live" data-live="' + p[0] + '" data-cur="' + p[1] + '"></span>';
    }
    return '<details class="cx-faq-item"' + (i === 0 ? ' open' : '') + '><summary><h3>' + esc(q[0]) + '</h3></summary><p>' + q[1] + live + '</p></details>';
  }).join('\n');

  var methodHtml = L.me.items.map(function (it) {
    return '<div><dt>' + esc(it[0]) + '</dt><dd>' + esc(it[1]) + '</dd></div>';
  }).join('\n');

  var footLinks = L.foot.links.map(function (l) {
    var ext = /^https?:/.test(l[0]);
    return '<a href="' + l[0] + '"' + (ext ? ' target="_blank" rel="noopener"' : '') + '>' + esc(l[1]) + '</a>';
  }).join('\n      ');

  function langLink(X) {
    return X === L
      ? '<a href="' + X.url.slice(ORIGIN.length) + '" aria-current="page">' + esc(X.langName) + '</a>'
      : '<a href="' + X.url.slice(ORIGIN.length) + '" hreflang="' + X.htmlLang + '" lang="' + X.htmlLang + '">' + esc(X.langName) + '</a>';
  }

  var heroUnits = L.heroUnits.split(' ');

  return '<!DOCTYPE html>\n' +
'<html lang="' + L.htmlLang + '" data-lang-pin="' + L.code + '">\n' +
'<head>\n' +
'<meta charset="UTF-8">\n' +
'<meta name="viewport" content="width=device-width, initial-scale=1.0">\n' +
'<!-- GENERATED by scripts/dog-calculator-pages.js: edit the copy there, then rerun it. -->\n' +
'<title>' + esc(L.title) + '</title>\n' +
'<meta name="description" content="' + esc(L.desc) + '">\n' +
'<meta name="theme-color" content="#ffffff">\n' +
'<meta name="color-scheme" content="light">\n' +
'<meta property="og:site_name" content="DOG ARMY">\n' +
'<meta property="og:locale" content="' + L.ogLocale + '">\n' +
'<meta property="og:locale:alternate" content="' + OTHER.ogLocale + '">\n' +
'<meta property="og:title" content="' + esc(L.ogTitle) + '">\n' +
'<meta property="og:description" content="' + esc(L.ogDesc) + '">\n' +
'<meta property="og:image" content="' + ORIGIN + L.og + '">\n' +
'<meta property="og:image:width" content="1200">\n' +
'<meta property="og:image:height" content="630">\n' +
'<meta property="og:image:alt" content="' + esc(L.ogAlt) + '">\n' +
'<meta property="og:type" content="website">\n' +
'<meta property="og:url" content="' + L.url + '">\n' +
'<meta name="twitter:card" content="summary_large_image">\n' +
'<meta name="twitter:title" content="' + esc(L.ogTitle) + '">\n' +
'<meta name="twitter:description" content="' + esc(L.ogDesc) + '">\n' +
'<meta name="twitter:image" content="' + ORIGIN + L.og + '">\n' +
'<link rel="icon" href="/public/favicon.ico" sizes="any">\n' +
'<link rel="icon" type="image/png" sizes="32x32" href="/public/favicon-32.png">\n' +
'<link rel="icon" type="image/png" sizes="16x16" href="/public/favicon-16.png">\n' +
'<link rel="apple-touch-icon" href="/public/apple-touch-icon.png">\n' +
'<link rel="preload" href="/public/fonts/geist-sans.woff2" as="font" type="font/woff2" crossorigin>\n' +
'<link rel="preconnect" href="https://ws.kraken.com">\n' +
'<link rel="preconnect" href="https://api.kraken.com" crossorigin>\n' +
'<link rel="stylesheet" href="/dog-calculator.css">\n' +
'<link rel="canonical" href="' + L.url + '">\n' +
'<link rel="alternate" hreflang="en" href="' + EN.url + '">\n' +
'<link rel="alternate" hreflang="pt-BR" href="' + PT.url + '">\n' +
'<link rel="alternate" hreflang="pt" href="' + PT.url + '">\n' +
'<link rel="alternate" hreflang="x-default" href="' + EN.url + '">\n' +
'<script type="application/ld+json">\n' + jsonLd(L) + '\n</script>\n' +
'</head>\n' +
'<body class="cx" data-cur="' + L.defCur + '" data-amount="1000000" data-now="' + esc(L.live.now) + '" data-mil="' + esc(L.live.mil) + '">\n' +
'<main class="cx-main" id="top">\n' +
'  <section class="cx-hero" aria-labelledby="page-title">\n' +
'    <p class="cx-langbar"><a class="cx-lang" href="' + OTHER.url.slice(ORIGIN.length) + '" hreflang="' + OTHER.htmlLang + '" lang="' + OTHER.htmlLang + '">' + esc(OTHER.langName) + '</a></p>\n' +
'    <h1 id="page-title">' + L.h1 + '</h1>\n' +
'    <p class="cx-tag">' + esc(L.tag) + '</p>\n' +
'    <div class="cx-live" id="cx-live">\n' +
'      <div class="cx-price"><span class="cx-price-l">' + esc(L.liveLbl) + '</span> <strong id="cx-p0" data-u="' + heroUnits[0] + '">—</strong> <span id="cx-chg" class="cx-chg"></span></div>\n' +
'      <div class="cx-price-sub">' + heroUnit('cx-p1', heroUnits[1]) + '<span class="cx-sep" aria-hidden="true">·</span>' + heroUnit('cx-p2', heroUnits[2]) + '</div>\n' +
'      <div class="cx-price-btc">' + btcImg(18) + '<span>1 BTC =</span> <strong id="cx-b0" data-u="' + heroUnits[0] + '">—</strong> <span id="cx-bchg" class="cx-chg"></span></div>\n' +
'      <div class="cx-status"><span class="cx-dot" aria-hidden="true"></span><span id="cx-status">' + esc(L.connecting) + '</span></div>\n' +
'    </div>\n' +
'    <form class="cx-card" id="cx-form" data-asset="DOG" autocomplete="off" novalidate>\n' +
'      <label class="cx-label" for="cx-dog">' + esc(f.have) + '</label>\n' +
'      <div class="cx-field"><input id="cx-dog" type="text" inputmode="decimal" enterkeyhint="done" spellcheck="false" value="">' +
'<span class="cx-cursel"><span class="cx-curlbl" id="cx-assetlbl" aria-hidden="true">DOG</span><select id="cx-asset" aria-label="' + esc(f.asset) + '">' +
'<option value="DOG">DOG · ' + esc(f.dog) + '</option><option value="BTC">BTC · ' + esc(f.btc) + '</option><option value="SATS">SATS · ' + esc(f.sats) + '</option></select></span></div>\n' +
'      ' + amountGroups + '\n' +
'      <label class="cx-label" for="cx-val">' + esc(f.worth) + '</label>\n' +
'      <div class="cx-field"><input id="cx-val" type="text" inputmode="decimal" enterkeyhint="done" spellcheck="false" value="">' +
'<span class="cx-cursel"><span class="cx-curlbl" id="cx-curlbl" aria-hidden="true">' + L.defCur + '</span><select id="cx-cur" aria-label="' + esc(f.cur) + '">\n' + selectHtml + '\n</select></span></div>\n' +
'      <div class="cx-chips" role="group" aria-label="' + esc(f.cur) + '">' + curChips + '</div>\n' +
'      <p class="cx-result" id="cx-result" aria-live="polite">—</p>\n' +
'      <p class="cx-also" id="cx-also"></p>\n' +
'      <div class="cx-actions"><span class="cx-hint">' + esc(f.hint) + '</span><button type="button" class="cx-mini" id="cx-share">' + esc(f.share) + '</button></div>\n' +
'    </form>\n' +
'    <div class="cx-src">\n' +
'      <img src="/public/kraken-logo-purple.svg" alt="Kraken" width="78" height="12">\n' +
'      <span>' + esc(L.kr.src) + '</span>\n' +
'      <a class="cx-ref" href="' + REFERRAL + '" target="_blank" rel="sponsored noopener">' + esc(L.kr.join) + ' ↗</a>\n' +
'    </div>\n' +
'    <p class="cx-disc">' + esc(L.kr.disc) + '</p>\n' +
'  </section>\n' +
'\n' +
'  <section id="moedas" class="cx-sec" aria-labelledby="h-moedas">\n' +
'    <h2 id="h-moedas">' + esc(L.tb.h2) + '</h2>\n' +
'    <p class="cx-lead">' + esc(L.tb.lead) + '</p>\n' +
'    <div class="cx-tablebox">\n' +
'      <input class="cx-search" id="cx-search" type="search" placeholder="' + esc(L.tb.search) + '" aria-label="' + esc(L.tb.search) + '" spellcheck="false">\n' +
'      <table class="cx-table" id="cx-table">\n' +
'        <thead><tr><th scope="col">' + esc(L.tb.cName) + '</th><th scope="col">' + esc(L.tb.c1) + '</th><th scope="col">' + esc(L.tb.c2) + '</th><th scope="col" id="cx-th-amt">' + esc(L.tb.cAmt) + '</th></tr></thead>\n' +
'        <tbody>\n' + rows + '\n</tbody>\n' +
'      </table>\n' +
'      <p class="cx-none" id="cx-none" hidden>' + esc(L.tb.none) + '</p>\n' +
'      <button type="button" class="cx-toggle" id="cx-toggle" data-more="' + esc(L.tb.more) + '" data-less="' + esc(L.tb.less) + '">' + esc(L.tb.more) + '</button>\n' +
'    </div>\n' +
'  </section>\n' +
'\n' +
'  <section id="mercado" class="cx-sec" aria-labelledby="h-mercado">\n' +
'    <h2 id="h-mercado">' + esc(mk.h2) + '</h2>\n' +
'    <p class="cx-lead">' + esc(mk.lead) + '</p>\n' +
'    <dl class="cx-stats">\n' +
stat('cx-m-last', mk.last) + stat('cx-m-chg', mk.chg) + stat('cx-m-high', mk.high) + stat('cx-m-low', mk.low) +
stat('cx-m-bid', mk.bid) + stat('cx-m-ask', mk.ask) + stat('cx-m-spread', mk.spread) + stat('cx-m-vol', mk.vol) +
stat('cx-m-mcap', mk.mcap, 'USD') + stat('cx-m-mcap2', mk.mcap, mcap2, mcap2) + stat('cx-m-btc', mk.btc) + stat('cx-m-upd', mk.upd) + '\n' +
'    </dl>\n' +
'  </section>\n' +
'\n' +
'  <section id="faq" class="cx-sec" aria-labelledby="h-faq">\n' +
'    <h2 id="h-faq">' + esc(L.faqH) + '</h2>\n' +
'    <div class="cx-faq">\n' + faqHtml + '\n    </div>\n' +
'  </section>\n' +
'\n' +
'  <section id="metodo" class="cx-sec" aria-labelledby="h-metodo">\n' +
'    <h2 id="h-metodo">' + esc(L.me.h2) + '</h2>\n' +
'    <p class="cx-lead">' + esc(L.me.lead) + '</p>\n' +
'    <dl class="cx-method">\n' + methodHtml + '\n    </dl>\n' +
'    <p class="cx-verify">' + esc(L.me.src) +
' <a href="https://api.kraken.com/0/public/Ticker?pair=DOGUSD" target="_blank" rel="noopener">Kraken DOG/USD</a>' +
' · <a href="https://api.kraken.com/0/public/Ticker?pair=XBTUSD" target="_blank" rel="noopener">Kraken BTC/USD</a>' +
' · <a href="https://open.er-api.com/v6/latest/USD" target="_blank" rel="noopener">ExchangeRate-API (USD)</a>' +
' · <a href="https://ordinals.com/rune/DOG%E2%80%A2GO%E2%80%A2TO%E2%80%A2THE%E2%80%A2MOON" target="_blank" rel="noopener">DOG on ordinals.com</a></p>\n' +
'  </section>\n' +
'</main>\n' +
'\n' +
'<footer class="cx-foot">\n' +
'  <div class="cx-foot-in">\n' +
'    <a class="cx-brand" href="/" aria-label="' + esc(L.foot.home) + '"><img src="/public/dog-army-mark-192.png" alt="" width="60" height="60" loading="lazy" decoding="async">' +
'<span class="cx-brand-t"><strong>DOG ARMY</strong><span>' + esc(L.foot.about) + '</span></span></a>\n' +
'    <nav class="cx-foot-nav" aria-label="DOG ARMY">\n      ' + footLinks + '\n    </nav>\n' +
'    <p class="cx-foot-lang">' + langLink(EN) + '<span aria-hidden="true">·</span>' + langLink(PT) + '</p>\n' +
'    <p class="cx-foot-fine">' + L.foot.src + ' ' + esc(L.foot.disc) + '</p>\n' +
'  </div>\n' +
'</footer>\n' +
'<script src="/dog-calculator.js"></script>\n' +
'<script defer src="/_vercel/insights/script.js"></script>\n' +
'</body>\n' +
'</html>\n';
}

function main() {
  [[EN, PT], [PT, EN]].forEach(function (pair) {
    var html = page(pair[0], pair[1]);
    fs.writeFileSync(path.join(ROOT, pair[0].file), html);
    console.log('wrote', pair[0].file, (html.length / 1024).toFixed(1) + ' KB');
  });
  console.log('currencies:', CODES.length);
}

main();
