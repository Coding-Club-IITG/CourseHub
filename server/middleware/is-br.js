import { registeredBR } from "../modules/br/registry.js";

export const isBR = async (req, res, next) => {
  if (await registeredBR(req.user?.email)) {
    next();
  } else {
    res.status(403).json({ message: "Not authorized as BR" });
  }
};
