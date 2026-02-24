import cors from 'cors'
import dotenv from 'dotenv'
import express from 'express'
import rateLimit from 'express-rate-limit'
import { Resend } from 'resend'
import { z } from 'zod'

dotenv.config()

const app = express()
app.use(express.json())

// Если фронт и бэк на разных доменах — укажите origin явно
app.use(
	cors({
		origin: true,
		credentials: false,
	}),
)

// Анти-спам: лимитируем запросы
app.use(
	'/api/email',
	rateLimit({
		windowMs: 60 * 1000, // 1 минута
		limit: 5, // 5 запросов/мин на IP
		standardHeaders: true,
		legacyHeaders: false,
	}),
)

const resend = new Resend(process.env.RESEND_API_KEY)

const EmailSchema = z.object({
	to: z.string().email(),
	subject: z.string().min(1).max(120),
	text: z.string().min(1).max(5000),
})

app.post('/api/email', async (req, res) => {
	const parsed = EmailSchema.safeParse(req.body)
	if (!parsed.success) {
		return res.status(400).json({
			error: 'validation_error',
			details: parsed.error.flatten(),
		})
	}

	const { to, subject, text } = parsed.data

	try {
		const result = await resend.emails.send({
			from: process.env.EMAIL_FROM,
			to,
			subject,
			text,
		})

		// Resend возвращает объект с id или error
		if (result?.error) {
			return res
				.status(502)
				.json({ error: 'email_provider_error', details: result.error })
		}

		return res.json({ ok: true, id: result.data?.id })
	} catch (e) {
		console.error(e)
		return res.status(500).json({ error: 'server_error' })
	}
})

app.get('/health', (req, res) => res.json({ ok: true }))

app.listen(process.env.PORT || 3001, () => {
	console.log(`Server started on http://localhost:${process.env.PORT || 3001}`)
})
