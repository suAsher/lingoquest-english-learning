import { HttpError } from "./errors.mjs";

export const fail = (status, code, message) => {
  throw new HttpError(status, code, message);
};
export const ok = (data) => ({ success: true, data });

export function bodyOf(request, allowed) {
  const body = request.body ?? {};
  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body) ||
    Object.keys(body).some((key) => !allowed.includes(key))
  ) {
    fail(400, "invalid_body", "请求字段无效");
  }
  return body;
}

export function textValue(value, label, max = 300, min = 1) {
  if (
    typeof value !== "string" ||
    value.trim().length < min ||
    value.trim().length > max ||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value)
  ) {
    fail(400, "invalid_input", `${label}格式无效`);
  }
  return value.trim();
}

export function integerValue(value, label, min, max) {
  if (!Number.isSafeInteger(value) || value < min || value > max)
    fail(400, "invalid_input", `${label}超出范围`);
  return value;
}

export function enumValue(value, options, label) {
  if (!options.includes(value)) fail(400, "invalid_input", `${label}无效`);
  return value;
}

export function booleanValue(value, label) {
  if (typeof value !== "boolean") fail(400, "invalid_input", `${label}无效`);
  return value;
}

export function pagination(query = {}) {
  const parse = (value, fallback, max) =>
    value === undefined
      ? fallback
      : typeof value === "string" && /^[1-9]\d*$/.test(value)
        ? integerValue(Number(value), "分页", 1, max)
        : fail(400, "invalid_pagination", "分页参数无效");
  const page = parse(query.page, 1, 1000000);
  const limit = parse(query.limit, 20, 100);
  return { page, limit, offset: (page - 1) * limit };
}

export function userTarget(ctx, actor, id) {
  const user = ctx.db.prepare("SELECT * FROM users WHERE id = ?").get(id);
  if (!user || user.status === "deleted")
    fail(404, "user_not_found", "用户不存在");
  if (actor.role !== "superadmin" && user.role !== "user")
    fail(403, "role_forbidden", "仅超级管理员可管理管理员账号");
  return user;
}
