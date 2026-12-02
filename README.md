# Xadrez Vega (APK Android)
Jogo de xadrez contra o Grão-Mestre Vega. Funciona offline.
O workflow gera um APK `release` assinado. Para configurá-lo:

1. Crie uma chave de assinatura e guarde o arquivo `.jks` em local seguro. Não o adicione ao repositório:
   ```sh
   keytool -genkeypair -v -keystore xadrez-vega-release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias xadrez-vega
   ```
2. Cadastre estes secrets no repositório GitHub: `ANDROID_KEYSTORE_BASE64` (conteúdo do `.jks` codificado em Base64), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` e `ANDROID_KEY_PASSWORD`.
   No Linux, obtenha o valor Base64 com `base64 -w 0 xadrez-vega-release.jks`.
3. Faça push para `main` ou execute **Actions > Build APK**. Baixe o artifact `xadrez-vega-apk`.

Se já instalou a versão `debug`, será preciso desinstalá-la antes de instalar este `release`, pois as assinaturas são diferentes. Depois disso, mantenha a mesma chave para todas as atualizações; perder ou trocar a chave impede atualizações diretas. A assinatura identifica a mesma chave, mas não garante que o Play Protect deixe de avisar sobre instalação por sideload. Para reduzir avisos de origem desconhecida para os usuários, distribua o app pela Google Play.

Para validar a busca da IA com Node.js: `node --test tests/ai.test.cjs`.
