"use server";

import { query } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { revalidatePath } from "next/cache";

export async function toggleAdminRoleAction(userId: number, makeAdmin: boolean) {
  const session = await getSession();
  if (!session || session.role !== "admin") throw new Error("Unauthorized");
  if (session.id === userId) throw new Error("Cannot change your own role");

  const newRole = makeAdmin ? "admin" : "customer";
  await query("UPDATE users SET role = $1 WHERE id = $2", [newRole, userId]);
  revalidatePath(`/admin/customers/${userId}`);
  revalidatePath("/admin/customers");
}

const ROLES = ["customer", "admin"] as const;
export type UserRole = (typeof ROLES)[number];

/** Set a user's role directly. Admin only; cannot change your own. */
export async function updateUserRole(userId: number, role: string) {
  const session = await getSession();
  if (!session || session.role !== "admin") throw new Error("Unauthorized");
  if (session.id === userId) throw new Error("Cannot change your own role");
  if (!ROLES.includes(role as UserRole)) throw new Error(`Invalid role: ${role}`);

  await query("UPDATE users SET role = $1 WHERE id = $2", [role, userId]);
  revalidatePath(`/admin/customers/${userId}`);
  revalidatePath("/admin/customers");
}
