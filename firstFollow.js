export function computeFirst(grammar) {
  const first = {};
  const nonTerminals = new Set(grammar.nonTerminals);

  for (const nonTerminal of grammar.nonTerminals) {
    first[nonTerminal] = new Set();
  }

  let changed = true;
  while (changed) {
    changed = false;
    for (const production of grammar.productionsList) {
      const lhs = production.lhs;
      const rhs = production.rhs;
      const initialSize = first[lhs].size;
      const sequenceFirst = computeFirstOfSequence(rhs, grammar, first);
      for (const symbol of sequenceFirst) {
        first[lhs].add(symbol);
      }
      if (first[lhs].size !== initialSize) {
        changed = true;
      }
    }
  }

  const firstSets = {};
  for (const nonTerminal of grammar.nonTerminals) {
    firstSets[nonTerminal] = Array.from(first[nonTerminal]).sort();
  }
  return firstSets;
}

export function computeFollow(grammar, firstSets) {
  const follow = {};
  const nonTerminals = new Set(grammar.nonTerminals);

  for (const nonTerminal of grammar.nonTerminals) {
    follow[nonTerminal] = new Set();
  }
  follow[grammar.startSymbol].add('$');

  let changed = true;
  while (changed) {
    changed = false;
    for (const production of grammar.productionsList) {
      const lhs = production.lhs;
      const rhs = production.rhs;
      for (let i = 0; i < rhs.length; i += 1) {
        const symbol = rhs[i];
        if (!nonTerminals.has(symbol)) {
          continue;
        }
        const tail = rhs.slice(i + 1);
        const tailFirst = computeFirstOfSequence(tail, grammar, firstSets);
        const initialSize = follow[symbol].size;
        for (const terminal of tailFirst) {
          if (terminal !== 'ε') {
            follow[symbol].add(terminal);
          }
        }
        if (tailFirst.has('ε') || tail.length === 0) {
          for (const terminal of follow[lhs]) {
            follow[symbol].add(terminal);
          }
        }
        if (follow[symbol].size !== initialSize) {
          changed = true;
        }
      }
    }
  }

  const followSets = {};
  for (const nonTerminal of grammar.nonTerminals) {
    followSets[nonTerminal] = Array.from(follow[nonTerminal]).sort();
  }
  return followSets;
}

export function computeFirstOfSequence(symbols, grammar, firstSets) {
  const result = new Set();
  if (symbols.length === 0) {
    result.add('ε');
    return result;
  }
  for (const symbol of symbols) {
    if (symbol === 'ε') {
      result.add('ε');
      break;
    }
    if (!grammar.nonTerminals.includes(symbol)) {
      result.add(symbol);
      break;
    }
    const symbolFirst = new Set(firstSets[symbol] || []);
    for (const token of symbolFirst) {
      if (token !== 'ε') {
        result.add(token);
      }
    }
    if (!symbolFirst.has('ε')) {
      break;
    }
  }
  const hasEpsilon = sym => {
    const set = firstSets[sym];
    if (set instanceof Set) {
      return set.has('ε');
    }
    return Array.isArray(set) ? set.includes('ε') : false;
  };
  if (symbols.every(sym => sym === 'ε' || (grammar.nonTerminals.includes(sym) && hasEpsilon(sym)))) {
    result.add('ε');
  }
  return result;
}
