import Joi from "joi";

export const validEmail = Joi.string()
  .email({ tlds: { allow: false } })
  .required();
