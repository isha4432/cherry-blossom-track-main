import server from "../../dist/server/server.js";

export default async (req: Request, context: unknown) => {
  return server.fetch(req, context, {});
};

export const config = {
  path: "/*",
};
