export const PASSWORD_RULES = [
  { key: "length", label: "Mínimo 8 caracteres", test: (v) => v.length >= 8 },
  { key: "upper", label: "Una letra mayúscula", test: (v) => /[A-Z]/.test(v) },
  { key: "lower", label: "Una letra minúscula", test: (v) => /[a-z]/.test(v) },
  { key: "number", label: "Un número", test: (v) => /[0-9]/.test(v) },
  { key: "symbol", label: "Un símbolo", test: (v) => /[^A-Za-z0-9]/.test(v) },
]

export const passwordChecks = (value = "") =>
  PASSWORD_RULES.map((rule) => ({ ...rule, ok: rule.test(value) }))

export const isPasswordSecure = (value = "") =>
  PASSWORD_RULES.every((rule) => rule.test(value))

export const passwordStrength = (value = "") => {
  const total = PASSWORD_RULES.filter((rule) => rule.test(value)).length
  return {
    score: total,
    total: PASSWORD_RULES.length,
    percent: Math.round((total / PASSWORD_RULES.length) * 100),
  }
}
