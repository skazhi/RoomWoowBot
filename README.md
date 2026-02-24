# Комната - AI Дизайн Интерьера (Telegram Mini App)

Готовый шаблон Telegram Mini App для AI-редизайна интерьеров. Пользователь загружает фото комнаты, выбирает стиль и получает новый дизайн от нейросети.

## Что понадобится

- Аккаунт на GitHub (бесплатно) - github.com
- Аккаунт на Vercel (бесплатно) - vercel.com
- Аккаунт на Kie.ai (нужно пополнить баланс) - kie.ai
- Telegram

## Шаг 1 - Создаём Telegram бота

1. Откройте Telegram, найдите @BotFather
2. Отправьте /newbot
3. Придумайте название бота (например: Дизайн Комнаты)
4. Придумайте username бота (например: my_room_design_bot)
5. BotFather пришлёт вам BOT_TOKEN - скопируйте и сохраните его
6. В описании бота укажите свой username как контакт поддержки

## Шаг 2 - Получаем API ключ Kie.ai

1. Зайдите на kie.ai и зарегистрируйтесь
2. Пополните баланс (минимум $5)
3. Перейдите в раздел API Key (kie.ai/api-key)
4. Скопируйте и сохраните ваш KIE_API_TOKEN

## Шаг 3 - Загружаем проект на GitHub

1. Зайдите на github.com и войдите в аккаунт
2. Нажмите "+" в правом верхнем углу, затем "New repository"
3. Repository name: любое название, например roomstyle-ai
4. Выберите Private (приватный)
5. НЕ ставьте галочки на README, .gitignore, license
6. Нажмите "Create repository"
7. На странице нового репозитория найдите текст "Get started by creating a new file or uploading an existing file"
8. Нажмите на ссылку "uploading an existing file"
9. Откройте папку komnata-template на компьютере
10. Выделите ВСЕ файлы и папки внутри неё (Cmd+A на Mac / Ctrl+A на Windows)
11. Перетащите их в окно браузера на GitHub
12. Дождитесь загрузки всех файлов
13. Внизу нажмите зелёную кнопку "Commit changes"

## Шаг 4 - Подключаем Vercel

1. Зайдите на vercel.com
2. Нажмите "Sign Up" и выберите "Continue with GitHub"
3. Нажмите "Add New Project"
4. Найдите ваш репозиторий в списке и нажмите "Import"
5. В настройках проверьте:
   - Framework Preset: Vite
   - Root Directory: ./
6. Раскройте "Environment Variables" и добавьте переменные (каждую отдельно, нажимая "+ Add More"):
   - Key: KIE_API_TOKEN / Value: ваш ключ от Kie.ai
   - Key: BOT_TOKEN / Value: токен бота от BotFather
   - Key: APP_URL / Value: пока оставьте пустым (добавим после деплоя)
   - Key: WEBHOOK_SECRET / Value: придумайте любую случайную строку (например: mysecret123456)
7. Нажмите "Deploy"
8. Дождитесь окончания деплоя (статус Ready)
9. Скопируйте URL вашего приложения (например: your-app.vercel.app)

## Шаг 5 - Добавляем APP_URL

1. В Vercel зайдите в ваш проект
2. Settings (вверху) -> Environment Variables
3. Добавьте: Key: APP_URL / Value: https://ваш-url.vercel.app (тот что скопировали)
4. Нажмите Save

## Шаг 6 - Подключаем Blob Storage

1. В Vercel зайдите в ваш проект
2. Нажмите вкладку "Storage" (вверху)
3. Нажмите "Create" напротив "Blob"
4. Введите любое имя (например: my-images)
5. Region: оставьте по умолчанию
6. Нажмите "Create"
7. Подключите к проекту: выберите ваш проект, оставьте все галочки, нажмите "Connect"
8. Токен BLOB_READ_WRITE_TOKEN добавится автоматически

## Шаг 7 - Загружаем приветственное видео

1. В разделе Storage -> ваш Blob Store нажмите "Upload"
2. Загрузите файл welcome_video.mp4 из папки проекта
3. После загрузки скопируйте URL видео
4. Зайдите в Settings -> Environment Variables
5. Добавьте: Key: WELCOME_VIDEO_URL / Value: скопированный URL видео

## Шаг 8 - Передеплой с новыми переменными

1. Зайдите в Deployments (вверху)
2. Найдите последний деплой
3. Нажмите три точки справа -> Redeploy
4. Дождитесь статуса Ready

## Шаг 9 - Настраиваем бота

1. Откройте @BotFather в Telegram
2. Отправьте /mybots
3. Выберите вашего бота
4. Bot Settings -> Menu Button -> Configure Menu Button
5. Вставьте URL: https://ваш-url.vercel.app
6. Введите название кнопки (например: Открыть приложение)
7. Нажмите Save

## Шаг 10 - Настраиваем webhook бота

1. Откройте в браузере ссылку (замените значения на свои):
   https://api.telegram.org/botВАШ_BOT_TOKEN/setWebhook?url=https://ваш-url.vercel.app/api/webhook&secret_token=ВАШ_WEBHOOK_SECRET
2. Вы должны увидеть: {"ok":true,"result":true,"description":"Webhook was set"}

## Шаг 11 - Проверяем

1. Откройте вашего бота в Telegram
2. Нажмите /start - должно прийти приветственное сообщение
3. Нажмите кнопку меню внизу - должно открыться приложение
4. Загрузите фото комнаты, выберите стиль, нажмите "Создать дизайн"
5. Дождитесь результата

## Частые проблемы

- Vercel не деплоит после изменений: проверьте что email вашего GitHub аккаунта совпадает с email на Vercel
- "Network error" при генерации: проверьте что KIE_API_TOKEN правильный и на Kie.ai есть баланс
- Фото не загружается: проверьте что Blob Storage подключен (шаг 6)
- Бот не отвечает на /start: проверьте что webhook настроен (шаг 10) и BOT_TOKEN правильный
- Приложение не открывается по кнопке: проверьте что APP_URL правильный и совпадает с URL в BotFather
