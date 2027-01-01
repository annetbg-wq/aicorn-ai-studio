const LIVE_CANARY_APP_TSX = [
  "import { useState } from 'react';",
  '',
  'export default function App() {',
  '  const [count, setCount] = useState(0);',
  '  return (',
  '    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, background: "#111827", color: "#f9fafb", fontFamily: "system-ui, sans-serif" }}>',
  '      <section data-testid="live-canary-surface" style={{ width: "min(560px, 100%)", display: "grid", gap: 16 }}>',
  '        <p style={{ margin: 0, color: "#93c5fd", fontSize: 13, fontWeight: 700, textTransform: "uppercase" }}>Live preview canary</p>',
  '        <h1 style={{ margin: 0, fontSize: 42, lineHeight: 1.05 }}>Counter ready</h1>',
  '        <p style={{ margin: 0, color: "#cbd5e1", lineHeight: 1.6 }}>This surface was generated through the real candidate, compile, final check, and promotion path.</p>',
  '        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>',
  '          <strong data-testid="count-value" style={{ fontSize: 36 }}>{count}</strong>',
  '          <button type="button" onClick={() => setCount(value => value + 1)} style={{ padding: "12px 16px", borderRadius: 8, border: "0", background: "#22c55e", color: "#052e16", fontWeight: 800, cursor: "pointer" }}>Increment</button>',
  '        </div>',
  '        <ul style={{ margin: 0, paddingLeft: 20, color: "#d1d5db" }}>',
  '          <li>Candidate materialized</li>',
  '          <li>Compiled preview mounted</li>',
  '          <li>Final live check passed</li>',
  '        </ul>',
  '      </section>',
  '    </main>',
  '  );',
  '}',
  '',
].join('\n');

const LIVE_CANARY_APP_CONFIG_TS = [
  'export const APP_CONFIG = {',
  "  name: 'Live Canary Counter',",
  "  tagline: 'Preview pipeline confidence.',",
  "  subtitle: 'A deterministic counter used to verify compiled preview promotion.',",
  "  primaryCtaLabel: 'Show product proof',",
  "  primaryCtaHref: '#product-proof',",
  "  secondaryCtaLabel: 'Increment',",
  "  secondaryCtaHref: '#counter',",
  '} as const;',
  '',
].join('\n');

const LIVE_CANARY_CONTENT_TS = [
  'export const CONTENT = {',
  "  eyebrow: 'Live preview canary',",
  "  title: 'Counter ready',",
  "  description: 'A deterministic product delta that proves generation, compilation, interaction, and preview promotion.',",
  '  previewPanels: {',
  "    overview: 'Candidate materialized and compiled.',",
  "    interaction: 'Interactive state survives the generated revision.',",
  "    release: 'Final live check can release preview ownership.',",
  '  },',
  '  status: [',
  "    'Candidate materialized',",
  "    'Compiled preview mounted',",
  "    'Final live check passed',",
  '  ],',
  '} as const;',
  '',
].join('\n');

const LIVE_CANARY_REPAIRED_CONTENT_TS = [
  "import { Gauge, ShieldCheck, Zap, type LucideIcon } from 'lucide-react';",
  '',
  "export const NAV_LINKS = [",
  "  { href: '#product-proof', label: 'Product proof' },",
  "  { href: '#counter', label: 'Counter' },",
  "  { href: '#pricing', label: 'Plans' },",
  "  { href: '#faq', label: 'FAQ' },",
  "] as const;",
  '',
  "export const SOCIAL_PROOF_LOGOS = ['Candidate', 'Compile', 'Promotion', 'Preview'] as const;",
  '',
  'interface Feature { icon: LucideIcon; title: string; body: string }',
  'export const FEATURES: readonly Feature[] = [',
  "  { icon: Zap, title: 'Fast feedback', body: 'A small product delta moves through the real generation path.' },",
  "  { icon: Gauge, title: 'Observable release', body: 'Each pipeline stage exposes a concrete readiness signal.' },",
  "  { icon: ShieldCheck, title: 'Contract safe', body: 'Locked skeleton modules keep their required import contract.' },",
  '] as const;',
  '',
  'export const STEPS = [',
  "  { number: '01', title: 'Generate', body: 'Produce only declared product slots.' },",
  "  { number: '02', title: 'Compile', body: 'Assemble those slots over the unchanged skeleton.' },",
  "  { number: '03', title: 'Promote', body: 'Release preview ownership only after final checks pass.' },",
  '] as const;',
  '',
  'export const PRICING = [',
  "  { name: 'Canary', monthly: 0, annual: 0, description: 'A deterministic release check.', features: ['Product delta', 'Live contract', 'Preview promotion'], cta: 'Run canary' },",
  "  { name: 'Continuous', monthly: 29, annual: 24, highlight: true, description: 'Repeated validation for active development.', features: ['Regression checks', 'Preview smoke', 'Release evidence'], cta: 'Keep validating' },",
  '] as const;',
  '',
  'export const FAQ = [',
  "  { q: 'What does this prove?', a: 'That generated product slots can compile and render over the unchanged skeleton.' },",
  "  { q: 'Does the agent rewrite the skeleton?', a: 'No. Generation remains constrained to the compiled product-slot allow-list.' },",
  '] as const;',
  '',
  'export const FOOTER_COLUMNS = [',
  "  { heading: 'Pipeline', links: [{ href: '#product-proof', label: 'Product proof' }, { href: '#counter', label: 'Counter' }] },",
  "  { heading: 'Release', links: [{ href: '#pricing', label: 'Plans' }, { href: '#faq', label: 'FAQ' }] },",
  '] as const;',
  '',
  'export const CONTENT = {',
  "  eyebrow: 'Live preview canary',",
  "  title: 'Counter ready',",
  "  description: 'A deterministic product delta that proves generation, compilation, interaction, and preview promotion.',",
  '  previewPanels: {',
  "    overview: 'Candidate materialized and compiled.',",
  "    interaction: 'Interactive state survives the generated revision.',",
  "    release: 'Final live check can release preview ownership.',",
  '  },',
  "  status: ['Candidate materialized', 'Compiled preview mounted', 'Final live check passed'],",
  '} as const;',
  '',
].join('\n');

const LIVE_CANARY_PRODUCT_DELTA_APP_TSX = [
  "import { useRef, useState } from 'react';",
  "import { APP_CONFIG } from './config/app';",
  "import { CONTENT } from './data/content';",
  '',
  'type PreviewTab = keyof typeof CONTENT.previewPanels;',
  '',
  'export default function App() {',
  '  const [count, setCount] = useState(0);',
  '  const [proofVisible, setProofVisible] = useState(false);',
  "  const [activePreviewTab, setActivePreviewTab] = useState<PreviewTab>('overview');",
  '  const proofRef = useRef<HTMLElement | null>(null);',
  '  const showProductProof = () => {',
  '    setProofVisible(true);',
  "    proofRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });",
  '  };',
  '  return (',
  '    <main className="min-h-screen bg-background text-foreground grid place-items-center p-6">',
  '      <section data-testid="live-canary-surface" className="w-full max-w-2xl grid gap-5">',
  '        <header className="grid gap-3 rounded-2xl border border-border bg-card p-5">',
  '          <p className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{CONTENT.eyebrow}</p>',
  '          <h1 className="text-4xl font-bold">{CONTENT.title}</h1>',
  '          <p className="text-muted-foreground">{CONTENT.description}</p>',
  '          <div className="flex flex-wrap gap-3">',
  '            <button type="button" onClick={showProductProof} className="rounded-lg bg-primary px-4 py-3 font-semibold text-primary-foreground">{APP_CONFIG.primaryCtaLabel}</button>',
  '            <button type="button" onClick={() => setCount(value => value + 1)} className="rounded-lg border border-border bg-secondary px-4 py-3 font-semibold text-secondary-foreground">{APP_CONFIG.secondaryCtaLabel}</button>',
  '          </div>',
  '        </header>',
  '        <section id="counter" className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4">',
  '          <span className="text-muted-foreground">Current count</span>',
  '          <strong data-testid="count-value" className="text-4xl">{count}</strong>',
  '        </section>',
  '        <section ref={proofRef} id="product-proof" aria-label="Product preview" className="grid gap-3 rounded-2xl border border-border bg-muted p-4">',
  '          {proofVisible ? (',
  '            <>',
  '              <div role="tablist" aria-label="Preview states" className="flex flex-wrap gap-2">',
  '                {(Object.keys(CONTENT.previewPanels) as PreviewTab[]).map(tabId => (',
  '                  <button key={tabId} type="button" role="tab" aria-selected={activePreviewTab === tabId} onClick={() => setActivePreviewTab(tabId)} className={activePreviewTab === tabId ? "rounded-lg bg-primary px-3 py-2 text-primary-foreground" : "rounded-lg bg-card px-3 py-2 text-foreground"}>{tabId}</button>',
  '                ))}',
  '              </div>',
  '              <p data-testid="product-preview-panel" className="text-foreground">{CONTENT.previewPanels[activePreviewTab]}</p>',
  '            </>',
  '          ) : (',
  '            <p className="text-muted-foreground">Product proof is ready. Use the primary action to reveal it.</p>',
  '          )}',
  '        </section>',
  '        <ul id="status" className="grid gap-1 pl-5 text-muted-foreground list-disc">',
  '          {CONTENT.status.map(item => <li key={item}>{item}</li>)}',
  '        </ul>',
  '      </section>',
  '    </main>',
  '  );',
  '}',
  '',
].join('\n');

const LIVE_CANARY_PASS2_HERO_TSX = [
  'type HeroProps = {',
  '  onShowProof: () => void;',
  '};',
  '',
  'export default function Hero({ onShowProof }: HeroProps) {',
  '  return (',
  '    <section aria-labelledby="canary-hero-title" style={{ display: "grid", gap: 10 }}>',
  '      <p style={{ margin: 0, color: "#93c5fd", fontSize: 13, fontWeight: 700, textTransform: "uppercase" }}>Live preview canary</p>',
  '      <h1 id="canary-hero-title" style={{ margin: 0, fontSize: 42, lineHeight: 1.05 }}>Counter ready</h1>',
  '      <p style={{ margin: 0, color: "#cbd5e1", lineHeight: 1.6 }}>A deterministic surface that proves generation, repair, compilation, and promotion.</p>',
  '      <div>',
  '        <button type="button" onClick={onShowProof} style={{ padding: "10px 14px", borderRadius: 8, border: "1px solid #60a5fa", background: "transparent", color: "#bfdbfe", fontWeight: 700, cursor: "pointer" }}>Show product proof</button>',
  '      </div>',
  '    </section>',
  '  );',
  '}',
  '',
].join('\n');

const LIVE_CANARY_PASS2_PREVIEW_TSX = [
  "import { useState } from 'react';",
  '',
  "const PANELS = { overview: 'Candidate materialized and compiled.', interaction: 'Interactive state survives the generated revision.', release: 'Final live check can release preview ownership.' } as const;",
  'type PreviewTab = keyof typeof PANELS;',
  '',
  'export default function ProductPreviewOrWorkflowExplanation() {',
  "  const [activePreviewTab, setActivePreviewTab] = useState<PreviewTab>('overview');",
  '  return (',
  '    <section aria-label="Product preview" style={{ display: "grid", gap: 10, padding: 14, border: "1px solid #334155", borderRadius: 10 }}>',
  '      <div role="tablist" aria-label="Preview states" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>',
  '        {(Object.keys(PANELS) as PreviewTab[]).map(tabId => (',
  '          <button key={tabId} type="button" role="tab" aria-selected={activePreviewTab === tabId} onClick={() => setActivePreviewTab(tabId)} style={{ padding: "8px 10px", borderRadius: 7, border: "1px solid #475569", background: activePreviewTab === tabId ? "#1d4ed8" : "#0f172a", color: "#f8fafc", cursor: "pointer" }}>{tabId}</button>',
  '        ))}',
  '      </div>',
  '      <p data-testid="product-preview-panel" style={{ margin: 0, color: "#dbeafe" }}>{PANELS[activePreviewTab]}</p>',
  '    </section>',
  '  );',
  '}',
  '',
].join('\n');

const LIVE_CANARY_PASS2_APP_TSX = [
  "import { useRef, useState } from 'react';",
  "import Hero from './pages/Hero';",
  "import ProductPreviewOrWorkflowExplanation from './pages/ProductPreviewOrWorkflowExplanation';",
  '',
  'export default function App() {',
  '  const [count, setCount] = useState(0);',
  "  const [activeSection, setActiveSection] = useState('hero');",
  '  const previewRef = useRef<HTMLElement | null>(null);',
  '',
  '  const showProductProof = () => {',
  "    setActiveSection('product-preview');",
  "    previewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });",
  '  };',
  '',
  '  return (',
  '    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, background: "#111827", color: "#f9fafb", fontFamily: "system-ui, sans-serif" }}>',
  '      <section data-testid="live-canary-surface" data-active-section={activeSection} style={{ width: "min(620px, 100%)", display: "grid", gap: 18 }}>',
  '        <Hero onShowProof={showProductProof} />',
  '        <div id="counter" style={{ display: "flex", alignItems: "center", gap: 12 }}>',
  '          <strong data-testid="count-value" style={{ fontSize: 36 }}>{count}</strong>',
  '          <button type="button" onClick={() => setCount(value => value + 1)} style={{ padding: "12px 16px", borderRadius: 8, border: "0", background: "#22c55e", color: "#052e16", fontWeight: 800, cursor: "pointer" }}>Increment</button>',
  '        </div>',
  '        <section ref={previewRef} id="product-proof">',
  '          <ProductPreviewOrWorkflowExplanation />',
  '        </section>',
  '        <ul id="status" style={{ margin: 0, paddingLeft: 20, color: "#d1d5db" }}>',
  '          <li>Candidate materialized</li>',
  '          <li>Compiled preview mounted</li>',
  '          <li>Final live check passed</li>',
  '        </ul>',
  '      </section>',
  '    </main>',
  '  );',
  '}',
  '',
].join('\n');

const LIVE_CANARY_PASS2_CRITIC_RESPONSE = JSON.stringify([
  {
    id: 'gap-001',
    briefPoint: 'Use the primary CTA to move to product proof is implemented end-to-end',
    status: 'missing',
    evidence: 'The initial canary surface has no product-proof navigation flow.',
    targetFile: 'App.tsx',
    requiredAction: 'Add a visible CTA that updates local section state and scrolls to product proof.',
    priority: 'must',
    source: 'completeness',
  },
  {
    id: 'gap-002',
    briefPoint: 'Switch the product preview content is implemented end-to-end',
    status: 'missing',
    evidence: 'The initial canary surface has no stateful product-preview tabs.',
    targetFile: 'App.tsx',
    requiredAction: 'Add deterministic preview tabs that swap visible panel content with React state.',
    priority: 'must',
    source: 'completeness',
  },
]);

const LIVE_CANARY_PASS2_IMPLEMENTER_RESPONSE = [
  `<<<FILE: src/App.tsx>>>\n${LIVE_CANARY_PRODUCT_DELTA_APP_TSX}\n<<<END>>>`,
].join('\n');


const LIVE_CANARY_QUALITY_APP_TSX = [
  "import { useRef, useState } from 'react';",
  "import Hero from './pages/Hero';",
  "import ProductPreviewOrWorkflowExplanation from './pages/ProductPreviewOrWorkflowExplanation';",
  '',
  'export default function App() {',
  '  const [count, setCount] = useState(0);',
  "  const [activeSection, setActiveSection] = useState('hero');",
  '  const previewRef = useRef<HTMLElement | null>(null);',
  '',
  '  const showProductProof = () => {',
  "    setActiveSection('product-preview');",
  "    previewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });",
  '  };',
  '',
  '  return (',
  '    <main className="min-h-screen bg-background text-foreground grid place-items-center p-6">',
  '      <section data-testid="live-canary-surface" data-active-section={activeSection} className="w-full max-w-2xl grid gap-5">',
  '        <Hero onShowProof={showProductProof} />',
  '        <div id="counter" className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4">',
  '          <strong data-testid="count-value" className="text-4xl">{count}</strong>',
  '          <button type="button" onClick={() => setCount(value => value + 1)} className="rounded-lg bg-primary px-4 py-3 font-semibold text-primary-foreground">Increment</button>',
  '        </div>',
  '        <section ref={previewRef} id="product-proof">',
  '          <ProductPreviewOrWorkflowExplanation />',
  '        </section>',
  '        <ul id="status" className="grid gap-1 pl-5 text-muted-foreground list-disc">',
  '          <li>Candidate materialized</li>',
  '          <li>Compiled preview mounted</li>',
  '          <li>Final live check passed</li>',
  '        </ul>',
  '      </section>',
  '    </main>',
  '  );',
  '}',
  '',
].join('\n');

const LIVE_CANARY_QUALITY_HERO_TSX = [
  'type HeroProps = { onShowProof: () => void };',
  '',
  'export default function Hero({ onShowProof }: HeroProps) {',
  '  return (',
  '    <section aria-labelledby="canary-hero-title" className="grid gap-3 rounded-2xl border border-border bg-card p-5">',
  '      <p className="text-sm font-semibold uppercase tracking-wide text-accent-foreground">Live preview canary</p>',
  '      <h1 id="canary-hero-title" className="text-4xl font-bold">Counter ready</h1>',
  '      <p className="text-muted-foreground">A deterministic surface that proves generation, repair, compilation, and promotion.</p>',
  '      <div>',
  '        <button type="button" onClick={onShowProof} className="rounded-lg border border-border bg-secondary px-4 py-2 font-semibold text-secondary-foreground">Show product proof</button>',
  '      </div>',
  '    </section>',
  '  );',
  '}',
  '',
].join('\n');

const LIVE_CANARY_QUALITY_PREVIEW_TSX = [
  "import { useState } from 'react';",
  '',
  "const PANELS = { overview: 'Candidate materialized and compiled.', interaction: 'Interactive state survives the generated revision.', release: 'Final live check can release preview ownership.' } as const;",
  'type PreviewTab = keyof typeof PANELS;',
  '',
  'export default function ProductPreviewOrWorkflowExplanation() {',
  "  const [activePreviewTab, setActivePreviewTab] = useState<PreviewTab>('overview');",
  '  return (',
  '    <section aria-label="Product preview" className="grid gap-3 rounded-2xl border border-border bg-muted p-4">',
  '      <div role="tablist" aria-label="Preview states" className="flex flex-wrap gap-2">',
  '        {(Object.keys(PANELS) as PreviewTab[]).map(tabId => (',
  '          <button key={tabId} type="button" role="tab" aria-selected={activePreviewTab === tabId} onClick={() => setActivePreviewTab(tabId)} className={activePreviewTab === tabId ? "rounded-lg bg-primary px-3 py-2 text-primary-foreground" : "rounded-lg bg-card px-3 py-2 text-foreground"}>{tabId}</button>',
  '        ))}',
  '      </div>',
  '      <p data-testid="product-preview-panel" className="text-foreground">{PANELS[activePreviewTab]}</p>',
  '    </section>',
  '  );',
  '}',
  '',
].join('\n');

const LIVE_CANARY_QUALITY_REPAIR_RESPONSE = [
  `<<<FILE: App.tsx>>>\n${LIVE_CANARY_PRODUCT_DELTA_APP_TSX}\n<<<END>>>`,
  `<<<FILE: data/content.ts>>>\n${LIVE_CANARY_REPAIRED_CONTENT_TS}\n<<<END>>>`,
].join('\n');

const LIVE_CANARY_PLAN_RESPONSE = JSON.stringify({
  appName: 'Live Canary Counter',
  summary: 'A stable one-screen counter used to prove live preview promotion.',
  pages: ['Home'],
  steps: [
    { id: 'think', label: 'Define the narrow canary surface' },
    { id: 'architect', label: 'Use one self-contained screen' },
    { id: 'code', label: 'Generate a React counter' },
    { id: 'theme', label: 'Apply a compact dark interface' },
    { id: 'save', label: 'Saving project' },
  ],
  assumptions: ['Keep the scenario intentionally small for CI stability'],
});

const LIVE_CANARY_ARCHITECT_RESPONSE = JSON.stringify({
  appName: 'Live Canary Counter',
  description: 'A minimal counter that proves the preview pipeline can ship a live generated surface.',
  theme: 'dark-slate',
  targetUser: 'Release engineer validating preview reliability',
  productStrategy: {
    coreAction: 'Increment a visible counter',
    retentionLoop: 'Not applicable for the canary',
    businessModel: 'free',
    paywall: {
      needed: false,
      trigger: '',
      lockedFeature: '',
      upgradeMessage: '',
      surface: 'inline',
    },
  },
  userJourney: {
    onboarding: {
      needed: false,
      reason: 'The canary has no user-specific setup',
      steps: [],
      completionAction: 'Open the counter immediately',
    },
    firstSession: 'The user sees a headline, a counter value, and an increment button.',
    returningSession: 'The same stable surface renders again.',
  },
  layout: {
    type: 'single',
    navigation: 'none',
    primaryColor: 'green action accent',
  },
  pages: [
    {
      path: '/',
      name: 'App',
      file: 'App.tsx',
      purpose: 'Render the live preview canary counter surface.',
      isMainScreen: true,
      showInNav: false,
      guard: { type: 'none' },
      uiSpec: 'One centered dark surface with a small label, a clear headline, explanatory text, a large numeric count, one increment button, and a short status list. The layout remains stable on mobile and desktop.',
      keyElements: ['Counter value', 'Increment button', 'Pipeline status list'],
    },
  ],
  authFlow: {
    type: 'none',
    reason: 'No identity is needed for the canary',
    localFirst: true,
    comment: 'Preview reliability only',
  },
  dataModel: {
    entities: [{ name: 'CounterState', fields: 'count: number' }],
    seedData: {
      needed: false,
      reason: 'The counter starts at zero',
      examples: [],
    },
    sharedState: 'count in App.tsx local state',
  },
  uxPatterns: {
    emptyStates: false,
    loadingSkeletons: false,
    searchAndFilter: false,
    onboarding: false,
    swipeActions: false,
    pullToRefresh: false,
    hapticFeedback: false,
    animations: 'none',
  },
  responsiveness: {
    primaryDevice: 'desktop',
    mobileFirst: false,
    maxWidth: 'max-w-2xl',
  },
  criticalUiRules: [
    'Render visible text immediately',
    'Expose one interactive button',
    'Avoid placeholder-only content',
  ],
  shadcnComponents: [],
  icons: [],
});

const LIVE_CANARY_TECH_RESPONSE = JSON.stringify({
  technicalBlueprint: {
    appShell: {
      routingStrategy: 'Single App.tsx route with no router',
      stateStrategy: 'Local count state in App.tsx',
      persistenceStrategy: 'No persistence required',
      guardStrategy: 'No guards',
    },
    fileStructure: [
      { file: 'App.tsx', purpose: 'Render the counter canary surface inside the landing product slot' },
      { file: 'config/app.ts', purpose: 'Provide product identity for the landing skeleton' },
      { file: 'data/content.ts', purpose: 'Provide product copy, proof panels, and status content' },
    ],
    componentContracts: [
      {
        file: 'App.tsx',
        responsibility: 'Own the counter state and visible canary UI',
        mustRender: ['Live preview canary label', 'Counter ready heading', 'Increment button'],
        uses: ['React useState'],
        localState: ['count: number'],
      },
    ],
    dataFlow: { entities: ['CounterState'] },
    criticalPaths: ['Initial render', 'Increment click'],
    implementationRisks: ['Keep output small and dependency-free'],
  },
});

const LIVE_CANARY_CODER_RESPONSE = JSON.stringify({
  artifact: {
    entry: 'src/App.tsx',
    dependencies: [],
    files: [
      {
        path: 'src/App.tsx',
        content: LIVE_CANARY_PRODUCT_DELTA_APP_TSX,
      },
      {
        path: 'src/config/app.ts',
        content: LIVE_CANARY_APP_CONFIG_TS,
      },
      {
        path: 'src/data/content.ts',
        content: LIVE_CANARY_CONTENT_TS,
      },
    ],
  },
});

const LIVE_CANARY_ARCHITECT_ANALYSIS_RESPONSE = JSON.stringify({
  productType: 'app',
  branchBriefSummary: 'One-screen counter canary for preview release confidence.',
  firstPassCapabilities: ['local-state'],
  deferredCapabilities: [],
  implementationOrder: ['Render the counter surface', 'Wire the increment button', 'Keep preview non-blank'],
  openQuestions: [],
});

// ProtoPipeline uses stream:false for ALL LLM calls. Route by system prompt keyword.
const LIVE_CANARY_PROTO_ARCHITECT_PLAN = JSON.stringify({
  appName: 'Live Canary Counter',
  skeleton: 'landing-page',
  summary: 'A minimal counter that proves the preview pipeline works end-to-end.',
  fileTree: {
    'src/App.tsx': 'Product slot: interactive counter, CTA-to-proof flow, and preview-state tabs',
    'src/config/app.ts': 'Product slot: stable name and CTA metadata required by the landing skeleton',
    'src/data/content.ts': 'Product slot: product copy, preview proof panels, and release status content',
  },
});

const LIVE_CANARY_PROTO_CODER_PLAN = [
  `<<<FILE: src/App.tsx>>>\n${LIVE_CANARY_PRODUCT_DELTA_APP_TSX}\n<<<END>>>`,
  `<<<FILE: src/config/app.ts>>>\n${LIVE_CANARY_APP_CONFIG_TS}\n<<<END>>>`,
  `<<<FILE: src/data/content.ts>>>\n${LIVE_CANARY_CONTENT_TS}\n<<<END>>>`,
].join('\n');

function responseTextForLLM(systemText, userText, stream) {
  if (!stream) {
    if (systemText.includes('fixing prototype quality gate failures')) {
      return LIVE_CANARY_QUALITY_REPAIR_RESPONSE;
    }
    if (systemText.includes('Pass 2 critic')) {
      return LIVE_CANARY_PASS2_CRITIC_RESPONSE;
    }
    if (systemText.includes('Pass 2 implementer')) {
      return LIVE_CANARY_PASS2_IMPLEMENTER_RESPONSE;
    }
    if (systemText.includes('senior product architect')) {
      return LIVE_CANARY_PROTO_ARCHITECT_PLAN;
    }
    if (
      systemText.includes('senior React') ||
      systemText.includes('fixing build errors')
    ) {
      return LIVE_CANARY_PROTO_CODER_PLAN;
    }
    return LIVE_CANARY_ARCHITECT_ANALYSIS_RESPONSE;
  }
  if (systemText.includes('Generate a step-by-step plan')) {
    return LIVE_CANARY_PLAN_RESPONSE;
  }
  if (systemText.includes('Senior Tech Lead')) {
    return LIVE_CANARY_TECH_RESPONSE;
  }
  if (
    systemText.includes('top-tier product founder') ||
    systemText.includes('web developer designing a landing page')
  ) {
    return LIVE_CANARY_ARCHITECT_RESPONSE;
  }
  if (
    systemText.includes('React') ||
    systemText.includes('developer') ||
    userText.includes('CURRENT USER REQUEST')
  ) {
    return LIVE_CANARY_CODER_RESPONSE;
  }
  return LIVE_CANARY_PLAN_RESPONSE;
}

module.exports = { responseTextForLLM };
