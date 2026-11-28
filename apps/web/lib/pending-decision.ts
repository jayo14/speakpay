import "server-only";

import { LANGUAGE_CODES } from "@speakpay/shared";
import { z } from "zod";

import { client as clientSchema, pubkey } from "./schemas";

/** Body for /api/voice-command/confirm and /cancel. */
export const pendingDecision = z.object({
  pending_id: z.string().uuid(),
  owner_pubkey: pubkey,
  client: clientSchema,
  language: z.enum(LANGUAGE_CODES).optional(), // spoken reply language
});
