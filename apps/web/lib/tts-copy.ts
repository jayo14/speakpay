// Every spoken verdict lives here (PRD §5.2: one file, <= 30 words each).
// English, plus Spanish and French (ElevenLabs Flash v2.5 speaks them). Yorùbá and Igbo users hear English
// for now: the TTS model can't speak those yet (packages/shared i18n `spoken`).

import { languageInfo } from "@speakpay/shared";

const sol = (lamports: number) => `${Number((lamports / 1e9).toFixed(4))} SOL`;

export const copy = {
  awaitingApproval: (vendor: string, lamports: number) =>
    `Verified. ${vendor} wants ${sol(lamports)}. Check the details and tap Proceed to pay.`,
  cancelled: () => "Cancelled. Nothing was sent.",
  passed: (vendor: string, plan: string, lamports: number) =>
    `Verified. ${vendor}, ${plan}, ${sol(lamports)}. Paid inside your limits. The receipt is on-chain.`,
  injection: () =>
    "Blocked. That page contains hidden instructions trying to hijack your payment. Nothing was sent.",
  onchainRejected: (errorName: string) => {
    const why: Record<string, string> = {
      VaultFrozen: "your vault is frozen",
      ExceedsMaxPerTx: "it exceeds your per-payment limit",
      ExceedsDailyCap: "it exceeds your daily cap",
      CooldownActive: "your cooldown hasn't finished",
      RecipientNotAllowlisted: "that wallet isn't on your allowlist",
      UnauthorizedAgent: "the agent key isn't authorized for this vault",
      InsufficientVaultBalance: "your vault balance is too low",
    };
    return `Rejected by Solana: ${why[errorName] ?? errorName}. No money moved.`;
  },
  roguePassed: (lamports: number) =>
    `That ${sol(lamports)} payment was inside your limits, so Solana allowed it.`,
  priceTooHigh: (price: number, max: number) =>
    `Not paid. The live price is ${price} SOL, above your limit of ${max} SOL.`,
  missingField: () => "I couldn't verify the price and wallet on that page, so I didn't pay.",
  badWallet: () => "The page lists an invalid Solana wallet, so I didn't pay.",
  frozenOffchain: () => "Your vault is frozen, so I didn't try to pay. Unfreeze it on the Vault tab first.",
  unknownIntent: () => "I didn't understand that. Try: check the Dev3pack page and pay if it's under 0.05 SOL.",
  emptyTranscript: () => "I didn't catch that. Hold the button and speak again.",
  freezeRequested: () => "Freezing your vault. Approve the request in your wallet.",
  frozen: () => "Vault frozen. Your agent can no longer spend.",
  scrapeError: () => "I couldn't verify that page right now, so nothing was sent.",
  chainError: () => "I couldn't reach Solana right now, so nothing was sent.",
  sttError: () => "I couldn't transcribe that right now. Please try again.",
};

export type Copy = typeof copy;

const es: Copy = {
  awaitingApproval: (vendor, lamports) => `Verificado. ${vendor} pide ${sol(lamports)}. Revisa los detalles y toca Continuar para pagar.`,
  cancelled: () => "Cancelado. No se envió nada.",
  passed: (vendor, plan, lamports) => `Verificado. ${vendor}, ${plan}, ${sol(lamports)}. Pagado dentro de tus límites. El recibo está en la cadena.`,
  injection: () => "Bloqueado. Esa página tiene instrucciones ocultas para secuestrar tu pago. No se envió nada.",
  onchainRejected: (errorName) => {
    const why: Record<string, string> = {
      VaultFrozen: "tu bóveda está congelada",
      ExceedsMaxPerTx: "supera tu límite por pago",
      ExceedsDailyCap: "supera tu límite diario",
      CooldownActive: "tu tiempo de espera no ha terminado",
      RecipientNotAllowlisted: "esa billetera no está en tu lista",
      UnauthorizedAgent: "la clave del agente no está autorizada",
      InsufficientVaultBalance: "el saldo de tu bóveda es muy bajo",
    };
    return `Rechazado por Solana: ${why[errorName] ?? errorName}. No se movió dinero.`;
  },
  roguePassed: (lamports) => `Ese pago de ${sol(lamports)} estaba dentro de tus límites, así que Solana lo permitió.`,
  priceTooHigh: (price, max) => `No pagado. El precio actual es ${price} SOL, por encima de tu límite de ${max} SOL.`,
  missingField: () => "No pude verificar el precio ni la billetera en esa página, así que no pagué.",
  badWallet: () => "La página muestra una billetera de Solana no válida, así que no pagué.",
  frozenOffchain: () => "Tu bóveda está congelada, así que no intenté pagar. Descongélala primero en Bóveda.",
  unknownIntent: () => "No entendí eso. Prueba: revisa la página de Dev3pack y paga si cuesta menos de 0.05 SOL.",
  emptyTranscript: () => "No te escuché. Mantén el botón y habla de nuevo.",
  freezeRequested: () => "Congelando tu bóveda. Aprueba la solicitud en tu billetera.",
  frozen: () => "Bóveda congelada. Tu agente ya no puede gastar.",
  scrapeError: () => "No pude verificar esa página ahora, así que no se envió nada.",
  chainError: () => "No pude conectar con Solana ahora, así que no se envió nada.",
  sttError: () => "No pude transcribir eso ahora. Inténtalo de nuevo.",
};

const fr: Copy = {
  awaitingApproval: (vendor, lamports) => `Vérifié. ${vendor} demande ${sol(lamports)}. Vérifiez les détails et touchez Continuer pour payer.`,
  cancelled: () => "Annulé. Rien n’a été envoyé.",
  passed: (vendor, plan, lamports) => `Vérifié. ${vendor}, ${plan}, ${sol(lamports)}. Payé dans vos limites. Le reçu est sur la chaîne.`,
  injection: () => "Bloqué. Cette page contient des instructions cachées pour détourner votre paiement. Rien n’a été envoyé.",
  onchainRejected: (errorName) => {
    const why: Record<string, string> = {
      VaultFrozen: "votre coffre est gelé",
      ExceedsMaxPerTx: "cela dépasse votre limite par paiement",
      ExceedsDailyCap: "cela dépasse votre limite quotidienne",
      CooldownActive: "votre délai d’attente n’est pas terminé",
      RecipientNotAllowlisted: "ce portefeuille n’est pas dans votre liste",
      UnauthorizedAgent: "la clé de l’agent n’est pas autorisée",
      InsufficientVaultBalance: "le solde de votre coffre est trop bas",
    };
    return `Refusé par Solana : ${why[errorName] ?? errorName}. Aucun argent n’a bougé.`;
  },
  roguePassed: (lamports) => `Ce paiement de ${sol(lamports)} respectait vos limites, donc Solana l’a autorisé.`,
  priceTooHigh: (price, max) => `Non payé. Le prix actuel est de ${price} SOL, au-dessus de votre limite de ${max} SOL.`,
  missingField: () => "Je n’ai pas pu vérifier le prix et le portefeuille sur cette page, donc je n’ai pas payé.",
  badWallet: () => "La page indique un portefeuille Solana invalide, donc je n’ai pas payé.",
  frozenOffchain: () => "Votre coffre est gelé, donc je n’ai pas essayé de payer. Dégelez-le d’abord dans Coffre.",
  unknownIntent: () => "Je n’ai pas compris. Essayez : vérifie la page Dev3pack et paie si c’est moins de 0.05 SOL.",
  emptyTranscript: () => "Je n’ai rien entendu. Maintenez le bouton et parlez à nouveau.",
  freezeRequested: () => "Gel de votre coffre. Approuvez la demande dans votre portefeuille.",
  frozen: () => "Coffre gelé. Votre agent ne peut plus dépenser.",
  scrapeError: () => "Je n’ai pas pu vérifier cette page pour l’instant, donc rien n’a été envoyé.",
  chainError: () => "Je n’ai pas pu joindre Solana pour l’instant, donc rien n’a été envoyé.",
  sttError: () => "Je n’ai pas pu transcrire cela. Réessayez.",
};

const SPOKEN: Partial<Record<string, Copy>> = { en: copy, es, fr };

/** Spoken lines in the user's language, or English where the voice model can't speak it yet. */
export function copyFor(lang: string | null | undefined): Copy {
  const info = languageInfo(lang);
  return (info.spoken && SPOKEN[info.code]) || copy;
}
