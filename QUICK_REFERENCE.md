# New Functions - Quick Reference

## LL(1) Parser Enhancements (`ll1Parser.js`)

### 1. analyzeGrammarLL1(grammar, firstSets, followSets)
**Detects LL(1) compatibility issues and suggests fixes**
```javascript
Returns: {
  hasIssues: boolean,
  issues: { leftRecursion, leftFactoring, conflicts },
  suggestedGrammar: { ... },
  summary: { leftRecursionCount, leftFactoringCount, conflictCount }
}
```

### 2. suggestFixesLL1(grammar)
**Apply transformations step-by-step with explanations**
```javascript
Returns: {
  steps: [ { name, description, type }, ... ],
  finalGrammar: { ... },
  isModified: boolean
}
```

### 3. parseLL1() - ENHANCED
**Same signature, NOW includes errorDetails in return**
```javascript
Returns: {
  trace: [...],
  error: string | null,
  errorDetails: {          // ← NEW
    message: string,
    reason: string,
    suggestion: string
  }
}
```

---

## LR(1) Parser Enhancements (`lr1Parser.js`)

### 4. explainLR1Conflicts(conflicts)
**Categorize and explain each conflict in human-readable terms**
```javascript
Returns: [
  {
    state: number,
    lookahead: string,
    type: 'shift-reduce' | 'reduce-reduce' | 'unknown',
    explanation: string,
    suggestion: string
  },
  ...
]
```

### 5. analyzeGrammarLR1(grammar)
**Complete LR(1) feasibility analysis**
```javascript
Returns: {
  hasConflicts: boolean,
  conflictCount: number,
  conflicts: [...],
  conflictExplanations: [...],
  message: string,
  summary: {
    shiftReduceCount: number,
    reduceReduceCount: number,
    unknownCount: number
  }
}
```

---

## Usage in IE (uiHandler.js)

### Updated Functions:
- `runGrammarAnalysis()` - Now uses `analyzeGrammarLL1()`
- `runLL1Simulation()` - Now shows `errorDetails` in status
- `renderLR1Table()` - Now displays conflict explanations
- `generateCorrectedGrammar()` - Now uses `suggestFixesLL1()`

### New State Properties:
```javascript
appState.ll1Analysis = analyzeGrammarLL1(...);
appState.lr1Analysis = analyzeGrammarLR1(...);
```

---

## Integration Pattern

```
Grammar Input
    ↓
+─── analyzeGrammarLL1() ←─ Check for issues
│
├─ generateCorrectedGrammar() ←─ Show suggestions
│
├─ buildLL1Table() + renderLL1Table()
│
└─ buildLR1Table() + analyzeGrammarLR1() ←─ Explain conflicts

User Input String
    ↓
parseLL1() + errorDetails ←─ Better error messages
    ↓
renderTrace()
```

---

## Example: Complete Workflow

```javascript
// 1. Analyze the grammar
const analysis = analyzeGrammarLL1(grammar, firstSets, followSets);

// 2. Show issues
if (analysis.hasIssues) {
  console.log(`Left recursion: ${analysis.summary.leftRecursionCount}`);
  console.log(`Left factoring: ${analysis.summary.leftFactoringCount}`);
  console.log(`LL(1) conflicts: ${analysis.summary.conflictCount}`);
  
  // 3. Suggest fixes
  const fixes = suggestFixesLL1(grammar);
  fixes.steps.forEach(s => console.log(`${s.name}: ${s.description}`));
  
  // 4. Use corrected grammar
  const correctedGrammar = fixes.finalGrammar;
  
  // 5. Re-analyze LR(1)
  const lr1Analysis = analyzeGrammarLR1(correctedGrammar);
  if (lr1Analysis.hasConflicts) {
    lr1Analysis.conflictExplanations.forEach(exp => {
      console.log(`${exp.type}: ${exp.explanation}`);
    });
  }
}

// 6. Parse input with better errors
const { trace, error, errorDetails } = parseLL1(grammar, table, tokens);
if (error) {
  console.log(`Error: ${errorDetails.message}`);
  console.log(`Because: ${errorDetails.reason}`);
  console.log(`Try: ${errorDetails.suggestion}`);
}
```

---

## Key Properties

### All Functions are:
✅ **Non-mutating** - never change original objects  
✅ **Modular** - can be used independently  
✅ **Well-documented** - clear explanations  
✅ **Backward compatible** - existing code still works  
✅ **Production-ready** - error handling included  

### All Analysis Results are:
✅ **Structured** - consistent object shapes  
✅ **Informative** - include explanations  
✅ **Actionable** - include suggestions  
✅ **Detailed** - multiple levels of analysis  

---

## Files Modified
- ✅ `ll1Parser.js` - Added 3 new exports
- ✅ `lr1Parser.js` - Added 2 new exports  
- ✅ `uiHandler.js` - Updated 4 functions + imports

---

**No breaking changes. All original functions preserved.**
