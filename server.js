import cors from 'cors'
import dotenv from 'dotenv'
import express from 'express'
import rateLimit from 'express-rate-limit'
import { Resend } from 'resend'
import { z } from 'zod'

dotenv.config()

const app = express()
app.use(express.json())

// 🔒 Лучше разрешить только ваш фронт-домен
// На первое время можно origin: true
app.use(
	cors({
		origin: [
			'http://localhost:5173',
			'https://resent-front.onrender.com', // поменяйте на ваш домен фронта
		],
	}),
)

// анти-спам
app.use(
	'/api/email',
	rateLimit({
		windowMs: 60 * 1000,
		limit: 10,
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

		console.log('RESEND_SEND_RESULT:', JSON.stringify(result))

		if (result?.error) {
			return res.status(502).json({
				error: 'email_provider_error',
				details: result.error,
			})
		}

		return res.json({ ok: true, id: result.data?.id })
	} catch (e) {
		console.error(e)
		return res.status(500).json({ error: 'server_error' })
	}
})

app.get('/health', (req, res) => res.json({ ok: true }))

const PORT = process.env.PORT || 3001
app.listen(PORT, () => console.log(`Server started on port ${PORT}`))
