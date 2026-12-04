# Сообщество на GitHub Pages и Firebase

Для этого сайта уже зарегистрировано Web-приложение в проекте **git-pages-f84f9**. Его публичная конфигурация и адрес базы записаны в [community/config.js](../community/config.js). Для старта выполните шаги 2–5. Если хотите создать отдельную копию приложения, начните с шага 1.

## 1. Создать новый проект для копии сайта

Откройте [Firebase Console](https://console.firebase.google.com/), выберите **Create a project** и задайте имя. Analytics для сайта необязателен. В **Project settings → General → Your apps** зарегистрируйте приложение типа **Web** (`</>`). Скопируйте значения объекта `firebaseConfig` в [community/config.js](../community/config.js). После создания базы добавьте выданный консолью `databaseURL`. Конфигурация Web App публичная. Приватный ключ сервисного аккаунта и файл `.env` для этой версии не требуются.

## 2. Включить вход по email

1. В [Firebase Authentication](https://console.firebase.google.com/project/git-pages-f84f9/authentication/providers) откройте **Get started → Sign-in method → Email/Password**. Включите первый переключатель Email/Password и нажмите **Save**.
2. В **Authentication → Settings → Authorized domains** добавьте `adlnocom.github.io`. Для разработки через `http://localhost:8000` добавьте также `localhost`.
3. Письмо сброса пароля использует стандартную страницу Firebase. Текст письма можно изменить в **Authentication → Templates**.

## 3. Опубликовать правила Realtime Database

1. В [Realtime Database проекта сайта](https://console.firebase.google.com/project/git-pages-f84f9/database) откройте экземпляр `git-pages-f84f9-default-rtdb`. Если создаёте новую базу, выберите регион и **Locked mode**. Скопируйте URL вкладки **Data** в поле `databaseURL`.
2. Откройте вкладку **Rules**, вставьте весь [community/database.rules.json](../community/database.rules.json) и нажмите **Publish**. Публикация файлов через GitHub Pages сама по себе правила Firebase не обновляет. Эти правила рассчитаны на отдельную базу сообщества.
3. Права действуют на уровне Firebase. Комментарии общедоступны. Избранное и профиль читает владелец, каждый голос принадлежит одному UID, глобальные закрепления и импорт доступны администратору. Адрес почты и пароль обрабатывает Firebase Authentication.

При установленном Firebase CLI тот же набор правил можно опубликовать из корня репозитория командой ниже. Для этого нужен вход в CLI под владельцем проекта.

```powershell
firebase deploy --only database --project git-pages-f84f9 --config community/firebase.json
```

Корневой `firebase.json`, корневой `database.rules.json` и проект по умолчанию в `.firebaserc` относятся к Tetris. В командах сообщества явно указаны его конфигурация и ID.

## 4. Открыть сайт и назначить администратора

1. В репозитории GitHub откройте **Settings → Pages → Build and deployment**. При публикации из ветки выберите **Deploy from a branch → main → /(root)**. После коммита и публикации откройте [страницу регистрации](https://adlnocom.github.io/login.html?mode=register). Локально ту же страницу можно открыть по адресу `http://localhost:8000/login.html?mode=register`.
2. Зарегистрируйтесь со своей почтой и именем. В **Firebase Authentication → Users** найдите именно свой email и скопируйте **User UID**.
3. В **Realtime Database → Data** добавьте по пути `community/admins/ВАШ_UID` значение логического типа **boolean** `true`. Если узла `admins` ещё нет, создайте его внутри существующего `community` с дочерней записью для своего UID. Не заменяйте всё дерево `community`.
4. Откройте ленту. Возле комментария появится **Закрепить в ленте**. Выдача роли привязана к UID. Одного совпадения отображаемого имени недостаточно.

В личном кабинете администратора раздел **Репозитории в портфолио** показывает публичные репозитории aDlnOcOM. Отметьте нужные и нажмите **Сохранить выбор**. Можно снять все отметки. При первом запуске выбраны cpu-affinity-tool, SimpleScreenShare и FLURUX.

## 5. Подключить модерацию и защиту входа

Перед обновлением правил и клиентских страниц разверните [сервис проверки комментариев](moderation.md) в проекте сайта. Новые тексты, правки и импорт требуют решения сервиса. Там же описана настройка серверной защиты входа.

## 6. Проверить опубликованную версию

- В первом браузере войдите и опубликуйте комментарий. В приватном окне откройте `comments.html` гостем. Новый текст должен появиться без обновления.
- В приватном окне создайте второй аккаунт, поставьте оценку и сохраните запись. В его кабинете она появится в «Избранном». После перезагрузки сессия сохранится. Выход из второго аккаунта в приватном окне не завершит сессию первого браузера.
- Закрепите комментарий первым аккаунтом с ролью администратора. Во втором окне проверьте звезду справа, список **star'ed** и переход к карточке при активном поиске.
- Откройте **Избранное** рядом с поиском. В списке видны личные закладки текущего аккаунта. Нажатие переносит к комментарию даже при активном поиске.
- На странице входа нажмите «Забыли пароль?» и завершите сброс через письмо на свою почту.
- Если браузер показывает отказ в доступе, сверьте опубликованные правила и выбранный экземпляр базы. Ошибка `auth/operation-not-allowed` указывает на отключённый провайдер Email/Password.

## Эмуляторы для локальной проверки

Для проверки нужны Node.js 22+, Firebase CLI и совместимая с ним Java. Команда поднимает Auth и Realtime Database с правилами сообщества, прогоняет интеграционные тесты и завершает эмуляторы. ID с префиксом `demo-` используется только для локальных данных.

```powershell
firebase emulators:exec --only "auth,database" --project demo-community --config community/firebase.json "node --test tests/firebase-emulator.mjs"
```

Для ручной проверки откройте два терминала в корне репозитория.

```powershell
firebase emulators:start --only "auth,database" --project demo-community --config community/firebase.json
```

```powershell
py -m http.server 9212 --bind 127.0.0.1
```

Откройте `http://127.0.0.1:9212/`. На этом порту клиент использует тестовый проект, 9210 для базы, 9211 для входа и 9213 для модерации. Сами эмуляторы Firebase поднимают только базу и вход. Интеграционный тест правил выдаёт тестовое решение напрямую в локальной базе. В остальных случаях сайт использует конфигурацию Web App.

Для ручной отправки комментариев через эмуляторы запустите третий терминал. Этим командам нужен действующий доступ к модели проекта сайта. Данные аккаунтов и мутов останутся в эмуляторах, текст будет проверен облачной моделью с обычной тарификацией. По истечении токена повторите обе команды.

```powershell
$env:MODERATION_MODEL_TOKEN = gcloud auth print-access-token
node moderation/server.mjs --emulators
```

[Настройка Firebase Web SDK](https://firebase.google.com/docs/web/alt-setup) · [Вход по паролю](https://firebase.google.com/docs/auth/web/password-auth) · [Правила Realtime Database](https://firebase.google.com/docs/database/security/rules-conditions) · [Ключи Web App](https://firebase.google.com/docs/projects/api-keys)
