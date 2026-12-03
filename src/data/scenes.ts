// How each project appears in the network scene. Order = scroll order on the home page.
export const ORDER = ["hydrawatch", "poec", "hallmark", "ibea", "dnr", "rdo"] as const;

export const KIND: Record<string, string> = {
  hydrawatch: "Machine learning · Real-time",
  poec: "Graph ML · Smart contracts",
  hallmark: "AI verification · Protocol",
  ibea: "DeFi security · Smart contracts",
  dnr: "Consent · Smart contracts · AI",
  rdo: "Cryptography · Smart contracts",
};

// Plain-words description of what the network is showing in each section.
export const CAPTION: Record<string, string> = {
  home: "A network. It changes shape as you scroll, into the structure behind each project.",
  hydrawatch: "A city's water pipes. Red marks the pipes around a detected leak.",
  poec: "Wallets trading with each other. Red is a circular-trading loop.",
  hallmark: "Evidence spiralling into one output, checked by a committee of three (in red).",
  ibea: "A shield over pooled funds. Red routes are emergency evacuations.",
  dnr: "A person's identity as a double helix. Red rungs are consent decisions.",
  rdo: "Vaults inside vaults. The lit core is the key only the owner can revoke.",
  lost: "The network, scattered. Click anywhere to send a ping through it.",
};

// Home-page pitch: why the project matters, in two sentences, plus three highlights. Facts from each README.
export const PITCH: Record<string, { pitch: string; highlights: string[] }> = {
  hydrawatch: {
    pitch: "Cities often notice a burst pipe 16+ hours late. HydraWatch reads live pressure data from a water network and raises the alarm in real time: three different models must agree before it alerts, and a graph neural network points to the pipes most likely leaking.",
    highlights: [
      "Ensemble of XGBoost, an LSTM autoencoder and a Graph Attention Network",
      "2-of-3 voting to cut false alarms, with TreeSHAP explaining every call",
      "Trained on the real KIOS LeakDB benchmark; live React dashboard over WebSockets",
    ],
  },
  poec: {
    pitch: "Fraud rings hide in how wallets trade with each other, not in any single transaction. PoEC pairs rule-based detectors with a graph neural network to catch circular trading, collusion rings and wash trading, then anchors every result on-chain so a finding can't be quietly changed later.",
    highlights: [
      "Hybrid engine: deterministic detectors plus a GNN for structural anomalies",
      "Result hashes anchored to a ResultAnchor contract on Sepolia and Monad",
      "Auditor console with interactive graphs, so you see the ring, not just a score",
    ],
  },
  hallmark: {
    pitch: "When you pay someone to run an AI model, you can't tell whether they ran the real one. Hallmark makes them prove it: operators post a bond, random verifiers re-run a share of jobs, and a cheater gets caught and slashed while the buyer is refunded.",
    highlights: [
      "Live for speech-to-text (Whisper large-v3) and OCR (Tesseract 5)",
      "4 Sourcify-verified contracts and the first settled x402 payment on Hedera",
      "SDK published on npm, plus an attack lab that shows cheaters getting caught",
    ],
  },
  ibea: {
    pitch: "In a DeFi exploit, funds drain in blocks while people take minutes to react. IBEA watches protocols around the clock, confirms a threat through M-of-N consensus and moves funds to pre-approved safe chains on its own, with five safety checks right before anything executes.",
    highlights: [
      "8 contracts on Somnia testnet, with Somnia AI agents verifying each threat",
      "ODIGGuard checks oracle health, TWAP deviation, depegs and destinations atomically",
      "Cross-chain evacuation through LI.FI, streamed to a live security dashboard",
    ],
  },
  dnr: {
    pitch: "Chatbots built from people's messages after they die already exist, and nobody asked the dead. DNR lets you decide while you're alive: you set what an AI may use, your heirs hold the keys, and any one of them can cut access mid-conversation.",
    highlights: [
      "Soulbound consent token (ERC-721 + ERC-5192) holding your rules and heirs",
      "Memories stay encrypted; consent is re-checked on-chain every 2 s while streaming",
      "An MCP server any AI assistant can ask before imitating someone",
    ],
  },
  rdo: {
    pitch: "Sending an encrypted file is easy; taking it back is not. RDO encrypts files in the browser, stores them on IPFS and lets the sender revoke access with one transaction, charge per view or block downloads, without anyone ever sharing a password.",
    highlights: [
      "AES-256-GCM and RSA-OAEP in the browser; the server never sees keys",
      "Keys derived from your wallet, so there's nothing to paste or send",
      "Pay-per-view and read/copy/download permissions enforced by a Sepolia contract",
    ],
  },
};
