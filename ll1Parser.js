import { computeFirstOfSequence } from './firstFollow.js';

export function buildLL1Table(grammar, firstSets, followSets) {
  const table = {};
  const conflicts = [];
  const terminals = [...grammar.terminals, '$'];

  for (const nonTerminal of grammar.nonTerminals) {
    table[nonTerminal] = {};
  }

  grammar.productionsList.forEach((production, index) => {
    const firstAlpha = computeFirstOfSequence(production.rhs, grammar, firstSets);
    const addSymbols = new Set([...firstAlpha].filter(symbol => symbol !== 'ε'));
    if (firstAlpha.has('ε')) {
      for (const followSymbol of followSets[production.lhs]) {
        addSymbols.add(followSymbol);
      }
    }

    addSymbols.forEach(symbol => {
      if (table[production.lhs][symbol]) {
        conflicts.push({ nonTerminal: production.lhs, terminal: symbol, existing: table[production.lhs][symbol], production, index });
      } else {
        table[production.lhs][symbol] = { production, index };
      }
    });
  });

  return { table, conflicts, terminals };
}

export function parseLL1(grammar, table, inputTokens) {
  const stack = ['$'];
  stack.push(grammar.startSymbol);
  const input = [...inputTokens, '$'];
  let pointer = 0;
  const trace = [];
  let finished = false;
  let error = null;

  while (!finished) {
    const stackSnapshot = [...stack];
    const inputSnapshot = input.slice(pointer);
    const top = stack.pop();
    const current = input[pointer];
    if (top === current && top === '$') {
      trace.push({ stack: stackSnapshot, input: inputSnapshot, action: 'accept' });
      finished = true;
      break;
    }

    if (!top) {
      error = 'Parsing stack emptied before acceptance.';
      trace.push({ stack: stackSnapshot, input: inputSnapshot, action: 'error', message: error });
      break;
    }

    if (top === current) {
      trace.push({ stack: stackSnapshot, input: inputSnapshot, action: `match ${current}` });
      pointer += 1;
      continue;
    }

    if (!grammar.nonTerminals.includes(top)) {
      error = `Unexpected terminal ${top} on stack while reading ${current}.`;
      trace.push({ stack: stackSnapshot, input: inputSnapshot, action: 'error', message: error });
      break;
    }

    const entry = table[top][current];
    if (!entry) {
      error = `No LL(1) table entry for ${top} and ${current}.`;
      trace.push({ stack: stackSnapshot, input: inputSnapshot, action: 'error', message: error });
      break;
    }

    const rhs = entry.production.rhs;
    const action = rhs.join(' ') === 'ε' ? `expand ${top} → ε` : `expand ${top} → ${rhs.join(' ')}`;
    trace.push({ stack: stackSnapshot, input: inputSnapshot, action });
    for (let i = rhs.length - 1; i >= 0; i -= 1) {
      if (rhs[i] !== 'ε') {
        stack.push(rhs[i]);
      }
    }
  }

  return { trace, error };
}
