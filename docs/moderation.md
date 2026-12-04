# Модерация обсуждения и защита входа

Главная, кабинет и форма записи работают на GitHub Pages. Для публикации комментариев используется Cloud Run в проекте Firebase **git-pages-f84f9**. Включите биллинг Google Cloud в этом проекте. Запросы к модели и облачные сервисы могут тарифицироваться. Файлы проекта Tetris для этой настройки не нужны.

## Развёртывание модератора

Выполните в PowerShell из корня сайта под учётной записью с правами на включение API, Cloud Build, Cloud Run и IAM. Команды создают сервисные аккаунты и публикуют HTTPS-обработчик. Первичная сборка через Cloud Build требует роли **Cloud Run Builder** у аккаунта сборки и **Service Account User** у пользователя, выполняющего развёртывание, на аккаунте запуска. При первом запуске разрешите создание репозитория Artifact Registry для Cloud Run.

```powershell
$project = 'git-pages-f84f9'
$region = 'europe-west1'
$runtime = "community-review@$project.iam.gserviceaccount.com"
$writer = "community-db@$project.iam.gserviceaccount.com"
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com iamcredentials.googleapis.com identitytoolkit.googleapis.com aiplatform.googleapis.com firebasedatabase.googleapis.com --project $project
gcloud iam service-accounts create community-review --project $project
gcloud iam service-accounts create community-db --project $project
gcloud projects add-iam-policy-binding $project --member "serviceAccount:$runtime" --role roles/aiplatform.user
gcloud projects add-iam-policy-binding $project --member "serviceAccount:$writer" --role roles/firebasedatabase.admin
gcloud iam service-accounts add-iam-policy-binding $writer --project $project --member "serviceAccount:$runtime" --role roles/iam.serviceAccountTokenCreator
$webKey = (Select-String -Path community/config.js -Pattern "apiKey: '([^']+)'").Matches[0].Groups[1].Value
gcloud run deploy community-moderation --project $project --region $region --source moderation --service-account $runtime --set-env-vars "FIREBASE_WEB_API_KEY=$webKey" --max-instances 3 --min-instances 0 --timeout 60s --allow-unauthenticated
```

Публичный HTTPS-адрес нужен браузеру для предварительного запроса CORS. Каждый запрос на модерацию требует действительный Firebase ID token проекта сайта и профиль пользователя. Обработчик сверяет токен через Identity Toolkit. Если публичный Web API key ограничен HTTP-реферерами, задайте в окружении Cloud Run отдельный ключ этого же проекта с разрешением на Identity Toolkit API для серверного вызова. Секреты в репозиторий добавлять не требуется.

Проверьте адрес с помощью `gcloud run services describe community-moderation --project git-pages-f84f9 --region europe-west1`. Клиент использует детерминированный адрес `https://community-moderation-282635107826.europe-west1.run.app/moderate`. Вызов этого пути методом POST без токена должен вернуть HTTP 401.

После развёртывания сервиса опубликуйте правила сообщества и обновите файлы GitHub Pages.

```powershell
firebase deploy --only database --project git-pages-f84f9 --config community/firebase.json
```

## Как принимается решение

Сервис передаёт в Gemini текст комментария. Имя, email и UID в запрос к модели не входят. Одна проверка обрабатывает все языки, смешанные фразы, транслитерацию и попытки замаскировать слова. Уверенное обнаружение брани, адресного оскорбления, травли или угрозы вызывает мут. Конструктивная критика допускается. Если модель не понимает контекст, ответ повреждён или провайдер недоступен, комментарий остаётся неопубликованным, а число нарушений сохраняется. Автоматическая классификация может ошибаться, особенно для редких языков и диалектов.

| Подтверждённое нарушение аккаунта | Мут |
| --- | --- |
| Первое | 20 минут |
| Второе | 40 минут |
| Третье | 24 часа |
| Четвёртое | Бессрочно |

Сроки и число нарушений хранятся в `community/moderation/<UID>`. Действующий мут запрещает новую публикацию и редактирование с любого устройства. Попытки во время мута не увеличивают счётчик. После истечения срока счётчик сохраняется. Одновременные запросы используют условную запись с ETag. Разрешение на публикацию действует две минуты и привязано к авторизованному UID, идентификатору записи, точному тексту и виду операции. Текст отклонённого комментария сервис не сохраняет в базе. При импорте неприемлемая архивная запись останавливает импорт без штрафа для администратора. Повторный импорт пропускает ранее добавленные записи.

Чтобы снять ошибочный мут, уполномоченный владелец проекта может заменить **только узел конкретного UID** на `{"strikes":0}` в Firebase Console. Клиентские аккаунты не могут менять этот узел.

## Защита Firebase Authentication

В **Authentication → Settings → User actions** включите **Email enumeration protection**. Форма входа показывает одинаковый ответ для неизвестного email и неверного пароля. После пяти ошибок браузер делает паузу на 30 секунд, при повторениях — до пяти минут. Ошибка Firebase `auth/too-many-requests` также приостанавливает повторную отправку.

Для серверной фильтрации автоматических попыток включите **Authentication with Identity Platform** в проекте сайта и reCAPTCHA Enterprise API. Приведённые команды настраивают защиту провайдера email/password для прямых обращений к API. Для нового проекта запустите сначала с `AUDIT`. Проверьте вход, регистрацию, сброс пароля и метрики. Затем повторите PATCH со значением `ENFORCE`. Порог ниже — начальная настройка для оценки на трафике сайта. Если в проекте уже есть собственные managedRules, сохраните их в массиве при обновлении.

```powershell
$project = 'git-pages-f84f9'
gcloud services enable recaptchaenterprise.googleapis.com --project $project
$headers = @{ Authorization = 'Bearer ' + (gcloud auth print-access-token); 'X-Goog-User-Project' = $project }
$url = "https://identitytoolkit.googleapis.com/admin/v2/projects/$project/config" + '?updateMask=recaptchaConfig.emailPasswordEnforcementState,recaptchaConfig.managedRules'
$mode = 'AUDIT'
$config = @{ recaptchaConfig = @{ emailPasswordEnforcementState = $mode; managedRules = @(@{ endScore = 0.3; action = 'BLOCK' }) } }
Invoke-RestMethod -Method Patch -Uri $url -Headers $headers -ContentType 'application/json' -Body ($config | ConvertTo-Json -Depth 5)
```

Официальная документация описывает настройку провайдера, защиту адресов и выдачу прав для сборки. [reCAPTCHA для Identity Platform](https://cloud.google.com/identity-platform/docs/recaptcha-enterprise) · [Защита от перебора email](https://cloud.google.com/identity-platform/docs/admin/email-enumeration-protection) · [Развёртывание Cloud Run из исходного кода](https://cloud.google.com/run/docs/deploying-source-code).
