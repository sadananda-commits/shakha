// access.ts - who is calling, and what they may see or manage.
// Same trust model as the rest of the API: the browser sends userId or adminEmail,
// the server checks that identity against the database.
import { sb, requireAdmin } from "./lib.ts";

export type Who = {
  admin: boolean;
  id: string;            // user id, or admin email
  name: string;
  viewShakhas: string[]; // home Shakha + Shakhas they coordinate (not used for admins)
  coordShakhas: string[];// Shakhas they may manage (not used for admins)
};

export async function identify(p: any): Promise<Who> {
  const adminEmail = String(p?.adminEmail ?? "").trim();
  const userId = String(p?.userId ?? "").trim();

  if (adminEmail) {
    await requireAdmin(adminEmail); // throws if not an Active Admin
    const { data } = await sb.from("users").select("full_name").ilike("email", adminEmail).limit(1);
    return {
      admin: true,
      id: adminEmail,
      name: data?.[0]?.full_name ?? adminEmail,
      viewShakhas: [],
      coordShakhas: [],
    };
  }

  if (userId) {
    const { data, error } = await sb
      .from("users")
      .select("user_id, full_name, shakha_id, account_status, role")
      .eq("user_id", userId)
      .limit(1);
    const u = data?.[0];
    if (error || !u) throw new Error("Please sign in again");
    if (u.account_status !== "Active") throw new Error("Your account is not active");

    let coord: string[] = [];
    if (u.role === "Shakha Coordinator") {
      const { data: rows } = await sb.from("shakha_coordinators").select("shakha_id").eq("user_id", userId);
      coord = (rows ?? []).map((r: any) => String(r.shakha_id));
    }
    const view = new Set<string>(coord);
    if (u.shakha_id) view.add(String(u.shakha_id));

    return {
      admin: u.role === "Admin" || u.role === "Super Admin",
      id: userId,
      name: u.full_name ?? userId,
      viewShakhas: [...view],
      coordShakhas: coord,
    };
  }

  throw new Error("Please sign in");
}

// ---- albums: 'common' or 'shakha-<ShakhaID>' ----
export const COMMON = "common";
export const albumOf = (shakhaId: string) => `shakha-${shakhaId}`;
export const shakhaOfAlbum = (album: string) => album.slice("shakha-".length);

export function validAlbum(album: string): boolean {
  return album === COMMON || /^shakha-[A-Za-z0-9_-]+$/.test(album);
}

export function canViewAlbum(who: Who, album: string): boolean {
  if (who.admin || album === COMMON) return true;
  return who.viewShakhas.includes(shakhaOfAlbum(album));
}

// Admins: every album. Coordinators: their own Shakha only. Common: admins only.
export function canManageAlbum(who: Who, album: string): boolean {
  if (who.admin) return true;
  if (album === COMMON) return false;
  return who.coordShakhas.includes(shakhaOfAlbum(album));
}

export function canManageShakha(who: Who, shakhaId: string): boolean {
  return who.admin || who.coordShakhas.includes(shakhaId);
}

export function clip(v: unknown, max: number): string {
  return String(v ?? "").trim().slice(0, max);
}

export function must(p: any, fields: string[]) {
  for (const f of fields) {
    if (p?.[f] === undefined || p?.[f] === null || String(p[f]).trim() === "") {
      throw new Error(`Missing field: ${f}`);
    }
  }
}
