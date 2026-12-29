import { sqlOne } from "./db";

export async function stage1AgreementSigned(creatorId: string): Promise<boolean> {
  const row = await sqlOne<{ id: string }>(
    "select id from contracts where creator_id = $1 and kind = 'stage1' and status = 'signed'",
    [creatorId],
  );
  return Boolean(row);
}
