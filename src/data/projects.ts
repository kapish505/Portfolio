// Every fact here comes from the project's own README on github.com/kapish505.
// "metric" is the track's "length": one honest number per project, with its unit.

export type Project = {
  slug: string;
  side: "A" | "B";
  no: string; // A1, A2 ...
  title: string;
  kicker: string; // one-line pitch
  metric: { value: string; label: string };
  role: string;
  year: string;
  stack: string[];
  repo: string;
  live?: string;
  image?: { src: string; alt: string };
  event?: string;
  summary: string;
  problem: string;
  built: { title: string; body: string }[];
  numbers: { value: string; label: string }[];
  pipeline: string[]; // shown as a typeset flow diagram
  honest: string; // limits / what it is not, from the README
};

export const projects: Project[] = [
  {
    slug: "hydrawatch",
    side: "A",
    no: "A1",
    title: "HydraWatch",
    kicker: "Finds and locates water-pipe leaks from pressure data, in real time.",
    metric: { value: "84.7%", label: "recall" },
    role: "ML + full stack",
    year: "2026",
    stack: ["PyTorch", "PyTorch Geometric", "XGBoost", "TreeSHAP", "FastAPI", "WebSockets", "React", "Vite"],
    repo: "https://github.com/kapish505/HydraWatch",
    image: { src: "/work/hydrawatch.jpg", alt: "HydraWatch dashboard: live XGBoost leak probability, feature impact, the Hanoi pipe network graph with alerted nodes, and an alert feed." },
    summary:
      "A streaming leak detector for water networks, trained on the imbalanced, real-world KIOS LeakDB SCADA benchmark (Hanoi network). Three independent models vote, and a graph model points to where the burst is.",
    problem:
      "Traditional leak detection leans on acoustic sensors and Minimum Night Flow analysis, which can take 16+ hours to register an anomaly during daytime demand.",
    built: [
      { title: "XGBoost classifier", body: "300 trees over 13 engineered features per junction: demand residuals, Z-score differentials and 6-hour variance windows." },
      { title: "LSTM autoencoder", body: "24-hour windows squeezed to an 8-dim latent space. It alarms when a daily routine stops reconstructing." },
      { title: "Graph Attention Network", body: "PyTorch Geometric model that propagates pressure changes along the real pipe graph to localise the burst." },
      { title: "2-of-3 consensus", body: "A critical alert needs two of the three architectures to agree, to stop false-alarm fatigue. TreeSHAP shows why each call was made." },
    ],
    numbers: [
      { value: "84.7%", label: "LSTM-AE detection recall" },
      { value: "0.56", label: "XGBoost F1 (MNF baseline ≈ 0.50)" },
      { value: "49.6%", label: "GAT top-3 localisation" },
      { value: "2 of 3", label: "models must agree" },
    ],
    pipeline: ["SCADA pressure stream", "13 features / junction", "XGBoost · LSTM-AE · GAT", "2-of-3 vote", "Alert + suspect nodes"],
    honest: "Runs as a local simulation over LeakDB traces (Hanoi_CMH), not on a live utility network.",
  },
  {
    slug: "poec",
    side: "A",
    no: "A2",
    title: "PoEC",
    kicker: "Financial forensics: graph ML finds circular trading, then proves it on-chain.",
    metric: { value: "4", label: "detector types" },
    role: "ML + full stack + contracts",
    year: "2026",
    stack: ["PyTorch Geometric", "NetworkX", "FastAPI", "Next.js", "Cytoscape.js", "Solidity", "Hardhat", "x402"],
    repo: "https://github.com/kapish505/PoEC-v3",
    live: "https://poec.vercel.app",
    image: { src: "/work/poec.jpg", alt: "PoEC landing page explaining the pipeline: Monad RPC, GNN analysis, zkVM proof, Merkle tree, on-chain anchor." },
    summary:
      "Proof of Economic Consensus combines deterministic rule-based auditing with Graph Neural Networks to flag circular trading, smurfing and wash trading across fragmented ledgers, then anchors the findings on-chain so they can't be quietly changed.",
    problem: "Fraud rings hide in the structure of a transaction graph, and audit results are easy to dispute after the fact.",
    built: [
      { title: "Hybrid engine", body: "Deterministic detectors (circular trading, dense collusion rings, wash trading), a GNN for structural anomalies, learned behavioural outliers, and a low-confidence watchlist." },
      { title: "Agent runtime", body: "An x402 TypeScript agent handles ingestion, analysis, proof bundling and anchoring." },
      { title: "Immutable evidence", body: "Result snapshots are hashed and anchored to a ResultAnchor contract on Sepolia / Monad, with a verify endpoint that checks a result hash against the chain." },
      { title: "Console", body: "Next.js dashboard with interactive Cytoscape graphs, so an auditor can see the ring, not just a score." },
    ],
    numbers: [
      { value: "4", label: "detector families" },
      { value: "3", label: "fraud patterns named" },
      { value: "2", label: "contracts: ResultAnchor, AgentRegistry" },
    ],
    pipeline: ["CSV / ledger", "Graph build (NetworkX)", "Rules + GNN", "Proof bundle", "ResultAnchor on-chain"],
    honest: "Contracts run on testnets (Sepolia / Monad). The zero-knowledge part is described as 'ZK-ready', not shipped.",
  },
  {
    slug: "hallmark",
    side: "A",
    no: "A3",
    title: "Hallmark",
    kicker: "A protocol that checks whether an AI model's output really came from the pinned model.",
    metric: { value: "2", label: "models verified" },
    role: "Protocol, contracts, SDK, ops",
    year: "2026",
    stack: ["Solidity", "Foundry", "Hedera", "x402", "Whisper large-v3", "Tesseract 5", "TypeScript", "ethers"],
    repo: "https://github.com/kapish505/Hallmark",
    live: "https://hallmark-two.vercel.app",
    image: { src: "/work/hallmark.jpg", alt: "Hallmark architecture: AI agent, x402 gateway and model manifests feeding the Hallmark core on Hedera, with bonded operators, evidence store and model containers." },
    summary:
      "Any service or contract can ask for ML work and get a verdict. Bonded operators run pinned model containers; a random verifier re-runs a share of jobs, and a committee settles disputes. Live today for speech-to-text and OCR.",
    problem: "When you pay someone to run a model, you can't tell whether they ran the big model, a cheaper one, or nothing at all.",
    built: [
      { title: "Contracts", body: "Escrow, bonds, PRNG draws, audits, a 3-member committee and slashing, plus a registry and a verdict interface other contracts can read." },
      { title: "Bond math", body: "Bonds are sized between a deterrence floor and a fairness ceiling; createJob reverts if no bond satisfies both." },
      { title: "Attack lab", body: "One click makes an operator cheat (garbage, smaller model, truncation, replay, no-show) so you can watch it get caught, slashed and the buyer refunded." },
      { title: "Published SDK", body: "@kapish505/hallmark-sdk, -contracts, -operator and -model-spec on npm; a smoke test installs them fresh and runs a job on testnet." },
    ],
    numbers: [
      { value: "2", label: "models live: Whisper large-v3, Tesseract 5" },
      { value: "3", label: "committee members per dispute" },
      { value: "4", label: "contracts, Sourcify-verified" },
      { value: "1st", label: "settled x402 payment on Hedera" },
    ],
    pipeline: ["Agent pays (x402)", "Gateway → createJob", "Executor commits", "Audit draw → verifier", "Verdict or slash"],
    honest: "A verdict says the output matches the pinned model. It does not say the output is true. Testnet, 0.x alpha packages.",
  },
  {
    slug: "dnr",
    side: "B",
    no: "B1",
    title: "Do Not Resurrect",
    kicker: "Decide, while you're alive, whether AI may imitate you after you die.",
    metric: { value: "5", label: "contracts on Sepolia" },
    role: "Full stack + contracts + MCP",
    year: "2026",
    event: "Kiroween 2026 · Frankenstein category",
    stack: ["Solidity", "Foundry", "ERC-721 + ERC-5192", "Next.js", "Privy", "Lit / Kavach", "Gemini", "MCP SDK", "viem", "IPFS"],
    repo: "https://github.com/kapish505/DNR",
    live: "https://dnr-ten.vercel.app",
    image: { src: "/work/dnr.jpg", alt: "DNR site: 'Stitched from five parts that were never meant to work together' with cards for consent contracts, key custody, sealed vault, the persona and the MCP server." },
    summary:
      "You write the rules once: what an AI may use, who may talk to it, which heirs speak for you. Memories stay encrypted until the rules say yes. Heirs can grant a time-limited 'summoning pass' and any single heir can revoke it, mid-sentence.",
    problem: "Chatbots built from dead people's messages already exist, and nobody asked the dead.",
    built: [
      { title: "Consent record", body: "A soulbound token (ERC-721 + ERC-5192) holding your rules, heartbeat and heirs; it becomes permanent at death once enough heirs confirm." },
      { title: "Summoning passes", body: "Time-limited, scoped, revocable. The single source of truth for who may read what." },
      { title: "Sealed memories", body: "Encrypted in the browser; the key is released only while the contract says the reader holds a valid pass, re-checked every 2 seconds mid-stream." },
      { title: "MCP server", body: "Any AI assistant can call check_consent before imitating someone, with no account or API key." },
    ],
    numbers: [
      { value: "5", label: "contracts, source-verified" },
      { value: "2 s", label: "consent re-check while streaming" },
      { value: "4", label: "MCP tools" },
      { value: "ML-DSA-65", label: "optional post-quantum signature" },
    ],
    pipeline: ["Your rules + heirs", "Encrypted memories", "Heirs confirm death", "Summoning pass", "Persona (revocable)"],
    honest: "Testnet only until audited. A consent record isn't a will.",
  },
  {
    slug: "ibea",
    side: "B",
    no: "B2",
    title: "IBEA",
    kicker: "Autonomous defence for DeFi capital: detect a threat, agree on it, evacuate funds.",
    metric: { value: "8", label: "contracts deployed" },
    role: "Full stack + contracts",
    year: "2026",
    stack: ["Solidity", "Foundry", "Next.js 15", "Hono", "Redis", "PostgreSQL", "WebSockets", "LI.FI", "viem / wagmi"],
    repo: "https://github.com/kapish505/IBEA",
    live: "https://ibea.vercel.app/",
    image: { src: "/work/ibea.jpg", alt: "IBEA landing page: Autonomous Defense Infrastructure, with ~500ms threat detection, ~2.5s semantic reasoning and ~3.0s time to evacuation." },
    summary:
      "Invariant-Bounded Escalation Architecture: a multi-tier defence system on Somnia that watches protocol TVL, validates threats with M-of-N consensus, and, when the threshold is crossed, moves funds cross-chain to pre-approved safe harbours, guarded by on-chain invariant checks.",
    problem: "When a DeFi exploit starts, humans react in minutes. The capital is gone in blocks.",
    built: [
      { title: "Reflex engine", body: "Node/Hono service polls DefiLlama TVL every 60 s and publishes over Redis pub/sub." },
      { title: "Consensus gate", body: "M-of-N threat validation and tier classification before anything escalates." },
      { title: "ODIGGuard", body: "Five invariant checks, atomically, right before execution; only SafeHarborRegistry destinations allowed." },
      { title: "Evacuation", body: "A custom relayer routes funds cross-chain through LI.FI, streamed live to an SRO dashboard." },
    ],
    numbers: [
      { value: "8", label: "contracts on Somnia testnet" },
      { value: "5", label: "invariant checks before execution" },
      { value: "60 s", label: "TVL polling interval" },
      { value: "~100 ms", label: "Somnia block time" },
    ],
    pipeline: ["DefiLlama TVL", "Reflex engine", "M-of-N gate", "ODIGGuard (5 invariants)", "LI.FI evacuation"],
    honest: "Runs on the Somnia Shannon testnet.",
  },
  {
    slug: "rdo",
    side: "B",
    no: "B3",
    title: "RDO",
    kicker: "Refusable Digital Objects: share an encrypted file, then take it back.",
    metric: { value: "0", label: "passwords exchanged" },
    role: "Full stack + contracts",
    year: "2026",
    stack: ["Solidity", "Web Crypto (AES-GCM, RSA-OAEP)", "IPFS / Pinata", "ethers v6", "Three.js", "Vanilla JS"],
    repo: "https://github.com/kapish505/RDO",
    live: "https://rdo-x.vercel.app",
    image: { src: "/work/rdo.jpg", alt: "RDO site explaining key vaulting, auto-decryption and real-world confidentiality use cases." },
    summary:
      "Encrypt a file in the browser, pin it to IPFS, and keep control after sending it: revoke access with one transaction, charge per view, or block copy and download. Keys come from the wallet, so nobody ever pastes a password.",
    problem: "Encrypting a file is easy. Delivering the key safely, and taking access back later, is not.",
    built: [
      { title: "Invisible PKI", body: "A hidden key pair is derived per wallet; files are encrypted to the recipient's public key, and their wallet unlocks it." },
      { title: "Refusable access", body: "The UI must ask the contract before decrypting, so a single revoke locks the file for good." },
      { title: "Pay-per-view", body: "Set a price in Sepolia ETH; the contract releases access only after payment." },
      { title: "No server trust", body: "AES-256-GCM in the browser, ciphertext on IPFS. The server never sees plaintext or keys." },
    ],
    numbers: [
      { value: "AES-256", label: "GCM, client-side" },
      { value: "1 tx", label: "to revoke access" },
      { value: "0", label: "external crypto libraries" },
    ],
    pipeline: ["File in browser", "AES-256-GCM", "IPFS (Pinata)", "Contract check", "Wallet unlocks"],
    honest: "Experimental beta on Sepolia. A screen can still be photographed; RDO raises the cost of leaking, it can't remove it.",
  },
];

// Bonus tracks: other repos, one line each (from their READMEs).
export const bonus = [
  { title: "PLNK", repo: "#contact", line: "My startup: a social and ticketing platform that connects people with curated events and the partners who run them.", tag: "Startup · building now" },
  { title: "LNMHacks 9.0", repo: "https://www.lnmhacks.com/", line: "Designed and built the site for my college's 48-hour hackathon and CTF: dithered pixel countdown, pixel-art scenes, dark mode.", tag: "Frontend · live" },
  { title: "MeridianOS", repo: "https://github.com/kapish505/agent-context-memory", line: "Persistent, verifiable, replayable memory for AI agents (LangGraph, CrewAI, AutoGen).", tag: "Python" },
  { title: "Genesis", repo: "https://github.com/kapish505/Genesis", line: "ASI:One agent that hires, vets and pays Agentverse specialists, then builds only the missing piece.", tag: "Python" },
  { title: "Black Pearl", repo: "https://github.com/kapish505/BlackPearl", line: "Operational-intelligence engine over GitHub, Slack, Calendar and Discord using Coral SQL + Gemini.", tag: "TypeScript" },
  { title: "CipherVault", repo: "https://github.com/kapish505/CipherVault", line: "AI agents pay for encrypted file access autonomously, on Monad.", tag: "TypeScript" },
  { title: "PocketGrav", repo: "https://github.com/kapish505/PocketGrav", line: "Phone-first dashboard streaming local AI-agent sessions to the web.", tag: "JavaScript" },
  { title: "0xConfess", repo: "https://github.com/kapish505/0xConfess", line: "Wallet-signed confession board with likes and dislikes.", tag: "JavaScript" },
];

// Skills: fader level = how many of the projects above use it (honest, countable).
export const desk: { channel: string; skills: { name: string; used: string[] }[] }[] = [
  {
    channel: "ML",
    skills: [
      { name: "PyTorch", used: ["A1", "A2"] },
      { name: "Graph neural nets", used: ["A1", "A2"] },
      { name: "XGBoost + SHAP", used: ["A1"] },
      { name: "LLM agents", used: ["B1", "Genesis", "Black Pearl", "MeridianOS"] },
      { name: "Model serving", used: ["A3", "A1"] },
    ],
  },
  {
    channel: "Web3",
    skills: [
      { name: "Solidity", used: ["A2", "A3", "B1", "B2", "B3"] },
      { name: "Foundry", used: ["A3", "B1", "B2"] },
      { name: "viem / ethers", used: ["A3", "B1", "B2", "B3"] },
      { name: "IPFS", used: ["B1", "B3"] },
      { name: "x402", used: ["A2", "A3", "CipherVault"] },
    ],
  },
  {
    channel: "Backend",
    skills: [
      { name: "FastAPI", used: ["A1", "A2"] },
      { name: "Node / Hono", used: ["A3", "B2", "Black Pearl"] },
      { name: "Redis + Postgres", used: ["B2", "A2", "B1"] },
      { name: "WebSockets", used: ["A1", "B2"] },
      { name: "MCP servers", used: ["B1"] },
    ],
  },
  {
    channel: "Frontend",
    skills: [
      { name: "TypeScript", used: ["A2", "A3", "B1", "B2", "CipherVault"] },
      { name: "React / Next.js", used: ["A1", "A2", "B1", "B2", "0xConfess"] },
      { name: "Three.js", used: ["B3", "Portfolio"] },
      { name: "Animation (GSAP, canvas)", used: ["LNMHacks", "Portfolio"] },
      { name: "Data viz", used: ["A1", "A2", "B2"] },
    ],
  },
  {
    channel: "Test / ship",
    skills: [
      { name: "forge test (fuzz, invariant)", used: ["B1", "A3"] },
      { name: "Vitest + Playwright", used: ["B1"] },
      { name: "Docker", used: ["A2", "A3"] },
      { name: "Vercel", used: ["A2", "A3", "B1", "B3", "PocketGrav"] },
    ],
  },
];
