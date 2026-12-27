import handler from "../server.mjs";

export default async function apiHandler(req, res) {
  return handler(req, res);
}