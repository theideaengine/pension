// Accounts: the rules for adding and changing one. An edit follows the same rules as an add.

import { z } from "zod";

export const ACCOUNT_TYPES = ["BROKERAGE", "ISA", "PENSION", "BANK", "CRYPTO", "OTHER"] as const;

const fields = {
  name: z.string().trim().min(1, "Name is required").max(100),
  type: z.enum(ACCOUNT_TYPES),
  provider: z.string().trim().max(100),
  accountNumber: z.string().trim().max(50),
  currency: z.string().length(3, "Currency code must be 3 letters").toUpperCase(),
  balance: z.number().finite("Balance must be a number").min(-1e13).max(1e13),
};

export const createAccountSchema = z.object({
  name: fields.name,
  type: fields.type,
  provider: fields.provider.optional(),
  accountNumber: fields.accountNumber.optional(),
  currency: fields.currency.optional(),
  balance: fields.balance.default(0),
});

export const updateAccountSchema = z
  .object({
    name: fields.name.optional(),
    type: fields.type.optional(),
    provider: fields.provider.optional(),
    accountNumber: fields.accountNumber.optional(),
    currency: fields.currency.optional(),
    balance: fields.balance.optional(),
    isActive: z.boolean().optional(),
  })
  .strict();
