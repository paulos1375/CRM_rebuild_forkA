import { isId } from "@/lib/domain/ids";
import { readPicture } from "@/lib/data/pictures";
import { logActionError } from "@/lib/log-error";

/**
 * The picture of an employee (spec/14). It is read from the private bucket on the server and passed on, so browsers
 * never talk to storage. The address carries the key of the picture (?v=), so it can be kept for a year: a new
 * picture is a new address. It is personal data, so only the browser of the person looking may keep it.
 */
export async function GET(_request: Request, ctx: RouteContext<"/employees/[id]/picture">) {
  const { id: raw } = await ctx.params;
  const id = Number(raw);
  if (!isId(id)) return new Response(null, { status: 404 });
  try {
    const picture = await readPicture(id);
    if (!picture) return new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
    return new Response(new Uint8Array(picture), {
      headers: { "Content-Type": "image/webp", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=31536000, immutable" },
    });
  } catch (error) {
    logActionError("employeePicture", error);
    return new Response(null, { status: 502, headers: { "Cache-Control": "private, no-store" } });
  }
}
