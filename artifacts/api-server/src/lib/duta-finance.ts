import { and, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { db, dutaMembers, dutaSimSubscriptions, dutaSimWithdrawals } from "@workspace/db";
import type { DutaFinanceInput } from "@workspace/api-zod";
import { directCommission, networkCommission } from "./duta-rules";
import { DomainError } from "./domain-error";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function financeSnapshot(tx: Tx, userId: string) {
  const direct = await tx.select().from(dutaMembers).where(and(eq(dutaMembers.sponsorId, userId), isNotNull(dutaMembers.joinedAt)));
  const directIds = direct.map((d) => d.userId);
  const network = directIds.length ? await tx.select().from(dutaMembers)
    .where(and(inArray(dutaMembers.sponsorId, directIds), isNotNull(dutaMembers.joinedAt))) : [];
  const all = [...direct, ...network];
  const subscriptions = all.length ? await tx.select().from(dutaSimSubscriptions)
    .where(inArray(dutaSimSubscriptions.userId, all.map((d) => d.userId))).orderBy(desc(dutaSimSubscriptions.startsAt)) : [];
  const commissions = subscriptions.map((s) => {
    const first = directIds.includes(s.userId);
    return {
      id: s.id, amountIdr: first ? directCommission(s.period) : networkCommission(s.period),
      earnedAt: s.startsAt.toISOString(), level: first ? 1 : 2,
      source: all.find((d) => d.userId === s.userId)!.referralCode, period: s.period,
    };
  }).filter((c) => c.amountIdr > 0);
  const withdrawals = await tx.select().from(dutaSimWithdrawals).where(eq(dutaSimWithdrawals.userId, userId))
    .orderBy(desc(dutaSimWithdrawals.requestedAt));
  const totalIdr = commissions.reduce((sum, c) => sum + c.amountIdr, 0);
  const reservedIdr = withdrawals.filter((w) => w.status === "processing").reduce((sum, w) => sum + w.amountIdr, 0);
  const withdrawnIdr = withdrawals.filter((w) => w.status === "succeeded").reduce((sum, w) => sum + w.amountIdr, 0);
  return {
    simulation: true, totalIdr, reservedIdr, withdrawnIdr,
    availableIdr: totalIdr - reservedIdr - withdrawnIdr,
    commissions,
    withdrawals: withdrawals.map(({ id, amountIdr, bank, accountLast4, status, requestedAt, updatedAt }) => ({
      id, amountIdr, bank, accountLast4, status,
      requestedAt: requestedAt.toISOString(), updatedAt: updatedAt.toISOString(),
    })),
  };
}
/** A member row lock serializes requests so parallel withdrawals cannot overspend. */
export async function transactFinance(userId: string, input?: DutaFinanceInput) {
  return db.transaction(async (tx) => {
    const [member] = await tx.select().from(dutaMembers).where(eq(dutaMembers.userId, userId)).for("update");
    if (!member) {
      if (input) throw new DomainError(400, "Daftar program Duta simulasi terlebih dahulu.");
      return { simulation: true, totalIdr: 0, availableIdr: 0, reservedIdr: 0, withdrawnIdr: 0, commissions: [], withdrawals: [] };
    }
    if (input?.action === "request") {
      if (!input.requestId || !input.amountIdr || !input.bank || !input.accountLast4 || !/^[\p{L} .-]{2,40}$/u.test(input.bank))
        throw new DomainError(400, "Isi nominal, bank contoh, dan empat digit contoh. Jangan masukkan rekening nyata.");
      const [previous] = await tx.select().from(dutaSimWithdrawals)
        .where(and(eq(dutaSimWithdrawals.userId, userId), eq(dutaSimWithdrawals.requestId, input.requestId)));
      if (previous) {
        if (previous.amountIdr !== input.amountIdr || previous.bank !== input.bank || previous.accountLast4 !== input.accountLast4)
          throw new DomainError(409, "ID permintaan sudah dipakai dengan rincian berbeda.");
        return financeSnapshot(tx, userId);
      }
      const current = await financeSnapshot(tx, userId);
      if (input.amountIdr > current.availableIdr) throw new DomainError(400, "Saldo komisi simulasi tidak cukup.");
      await tx.insert(dutaSimWithdrawals).values({
        userId, requestId: input.requestId, amountIdr: input.amountIdr, bank: input.bank,
        accountLast4: input.accountLast4, status: "processing",
      });
    } else if (input) {
      if (!input.withdrawalId) throw new DomainError(400, "Pilih penarikan simulasi.");
      const [withdrawal] = await tx.select().from(dutaSimWithdrawals)
        .where(and(eq(dutaSimWithdrawals.userId, userId), eq(dutaSimWithdrawals.id, input.withdrawalId)));
      if (!withdrawal) throw new DomainError(404, "Penarikan simulasi tidak ditemukan.");
      if (withdrawal.status !== "processing") throw new DomainError(409, "Penarikan ini sudah selesai disimulasikan.");
      await tx.update(dutaSimWithdrawals).set({
        status: input.action === "succeed" ? "succeeded" : "failed", updatedAt: new Date(),
      }).where(eq(dutaSimWithdrawals.id, withdrawal.id));
    }
    return financeSnapshot(tx, userId);
  });
}
