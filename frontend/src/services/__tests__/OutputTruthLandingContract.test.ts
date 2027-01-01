import { describe, expect, it } from 'vitest';
import { analyzeOutputTruth } from '../../shared/outputTruth';

const files = {
  'src/App.tsx': `import { useState } from 'react';
    import { title } from './config/app'; import { features } from './data/content';
    export default function App() { const [count, setCount] = useState(0);
      return <main><header><h1>{title}</h1><p>Understand your release in seconds.</p></header>
      <section><p>Current count: {count}</p><button onClick={() => setCount(count + 1)}>Increment</button></section>
      <section><ul>{features.map(feature => <li key={feature.title}>{feature.title}: {feature.text}</li>)}</ul></section></main>;
    }`,
  'src/config/app.ts': `export const title = 'Release counter'; export const description = 'Explore a visible product action before committing your resources'; export const navigation = [{ title: 'Counter', href: '#counter' }];`,
  'src/data/content.ts': `export interface Feature { title: string; text: string }; export const features: Feature[] = [{ title: 'Instant feedback', text: 'Keep track of each interaction' }, { title: 'Clear proof', text: 'Understand the current result' }];`,
};
describe('single-route landing respects declared product slots', () => {
  it('accepts the three substantive product files without invented pages and hooks', () => {
    const truth = analyzeOutputTruth({ files, routeCount: 1, skeletonId: 'landing-page', previewEntryFile: 'src/App.tsx' });
    expect(truth.outputStructurePassed).toBe(true);
    expect(truth.deltaStructurePassed).toBe(true);
    expect(truth.architecturalRichnessPassed).toBe(true);
    expect(truth.passed).toBe(true);
  });
  it('does not let architecture documents replace missing product data or config', () => {
    const truth = analyzeOutputTruth({ files: { 'src/App.tsx': files['src/App.tsx'],
      'src/docs/architect/product-plan.json': JSON.stringify({ text: 'Internal architectural evidence '.repeat(40) }) },
      skeletonId: 'landing-page', routeCount: 1 });
    expect(truth.passed).toBe(false);
    expect(truth.architecturalRichnessPassed).toBe(false);
  });
  it('does not apply the single-route exception to a multi-route request', () => {
    const truth = analyzeOutputTruth({ files, skeletonId: 'landing-page', routeCount: 2 });
    expect(truth.passed).toBe(false);
    expect(truth.structure.requiredOutputClasses).toContain('hooks-state');
    expect(truth.structure.minMeaningfulPageFiles).toBe(2);
  });
});
