export function parseGrammar(grammarText) {
  const lines = grammarText
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(line => line.length > 0 && !line.startsWith('#'));

  if (lines.length === 0) {
    throw new Error('Grammar text is empty.');
  }

  const productionsList = [];
  const nonTerminals = new Set();

  for (const line of lines) {
    const arrowIndex = line.indexOf('->');
    if (arrowIndex < 0) {
      throw new Error(`Invalid production: ${line}`);
    }
    const lhs = line.slice(0, arrowIndex).trim();
    const rhsText = line.slice(arrowIndex + 2).trim();
    if (!lhs) {
      throw new Error(`Missing left-hand side in production: ${line}`);
    }
    nonTerminals.add(lhs);
    const alternatives = rhsText.split('|').map(part => part.trim());
    for (const alternative of alternatives) {
      const symbols = alternative === '~' || alternative.toLowerCase() === 'eps' || alternative === ''
        ? ['~']
        : alternative.split(/\s+/).filter(Boolean);
      if (symbols.length === 0) {
        symbols.push('~');
      }
      productionsList.push({ lhs, rhs: symbols });
    }
  }

  const productions = {};
  for (const production of productionsList) {
    if (!productions[production.lhs]) {
      productions[production.lhs] = [];
    }
    productions[production.lhs].push(production.rhs);
  }

  const terminals = new Set();
  for (const { rhs } of productionsList) {
    for (const symbol of rhs) {
      if (symbol === 'ε' || symbol === '~') {
        continue;
      }
      if (!nonTerminals.has(symbol)) {
        terminals.add(symbol);
      }
    }
  }

  const startSymbol = productionsList[0].lhs;
  return {
    startSymbol,
    nonTerminals: Array.from(nonTerminals),
    terminals: Array.from(terminals),
    productions,
    productionsList,
  };
}

export function tokenizeInput(inputText, grammar = null) {
  const trimmed = inputText.trim();
  if (!trimmed) return [];
  
  // If grammar is provided and has multi-character terminals, use space-based tokenization
  if (grammar && grammar.terminals.some(t => t.length > 1)) {
    return trimmed
      .replace(/([+\-*()[\]{}|])/g, ' $1 ')
      .split(/\s+/)
      .filter(Boolean);
  }
  
  // Otherwise, remove all whitespace and split into individual characters
  return trimmed.replace(/\s+/g, '').split('');
}
