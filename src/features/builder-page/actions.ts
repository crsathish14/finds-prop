"use server";

import { defineAction } from "@/server/actions/define-action";
import { revealBuilderContactConfig } from "./action-config";
import { revealBuilderPhone } from "./contact-service";
import { createBuilderContactStore } from "./contact-store";

/**
 * Shows a builder's phone to a signed-in visitor with a verified phone. The number is returned to that one caller and
 * never placed in a page; the log records the builder's id, not the number.
 */
export const revealBuilderContact = defineAction({
  ...revealBuilderContactConfig,
  handler: async ({ input, log }) => {
    const { phone } = await revealBuilderPhone(createBuilderContactStore(), input.builderId);
    log.info("builder contact shown", { builderId: input.builderId });
    return { phone };
  },
});
