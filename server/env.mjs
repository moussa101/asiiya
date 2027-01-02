const SECRET_ENV = ['ASYA_EMAIL', 'ASYA_PASSWORD', 'XAI_API_KEY', 'GROK_API_KEY', 'GOOGLE_CLIENT_SECRET', 'OPENAI_CLIENT_SECRET']

export function scrubbedEnv(base = process.env) {
  const env = { ...base }
  for (const key of SECRET_ENV) delete env[key]
  return env
}
