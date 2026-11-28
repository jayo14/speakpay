export function formatError(error: unknown) {
  let msg = 'Unknown error occurred'
  if (error instanceof Error) {
    msg = error.message
  } else if (error && typeof error === 'object' && 'message' in error) {
    msg = String(error.message)
  } else if (typeof error === 'string' && error.trim().length > 0) {
    msg = error
  }

  if (/local association cancelled|cancelled by user/i.test(msg)) {
    return 'Wallet connection cancelled. Make sure Phantom/Solflare is unlocked and set to Solana Devnet (Phantom: Settings → Developer Settings → Testnet Mode → Solana Devnet), then try again.'
  }
  return msg
}
