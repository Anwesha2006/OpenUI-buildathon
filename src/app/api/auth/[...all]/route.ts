import { identity, capabilities } from "@/lib/server/identity";
import {
  describeDatabaseError,
  reserve,
  transaction,
} from "@/lib/server/db";
import { sign } from "@/lib/server/auth";
import { Fault } from "@/lib/contracts";
export const runtime = "nodejs";
async function handle(req: Request) {
  try {
    if (!capabilities().accounts)
      throw new Fault(
        503,
        "Accounts need configuration. Practice is available.",
      );
    if (req.method === "POST") {
      const ip = process.env.VERCEL
        ? req.headers.get("x-vercel-forwarded-for")
        : "local";
      await transaction((q) =>
        reserve(
          q,
          "auth:" +
            sign(ip || "unknown") +
            ":" +
            Math.floor(Date.now() / 60000),
          1,
          40,
        ),
      );
    }
    return await (await identity()).handler(req);
  } catch (e) {
    if (!(e instanceof Fault))
      console.warn({
        step: "auth",
        method: req.method,
        status: 503,
        error: describeDatabaseError(e),
      });
    return Response.json(
      {
        message:
          e instanceof Fault ? e.message : "Account service unavailable.",
      },
      { status: e instanceof Fault ? e.status : 503 },
    );
  }
}
export { handle as POST, handle as GET };
