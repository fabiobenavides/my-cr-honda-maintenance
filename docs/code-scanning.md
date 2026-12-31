# Code scanning / Análisis estático

## English

The GitHub Actions advanced CodeQL workflow analyzes JavaScript and TypeScript on pull requests to `develop`, pushes to `develop`, a weekly schedule on the default branch and manual runs. Actions are pinned to commit SHAs and permissions are restricted to code scanning. Findings appear in the repository's Security → Code scanning tab. A passing scan means analysis completed; review actual alerts separately. Do not turn on default CodeQL setup over this advanced workflow. After merging and verifying the first default-branch run, use the relevant CodeQL checks in branch rules. Dependency scanning and secret scanning are separate controls.

## Español

El workflow avanzado de CodeQL analiza JavaScript y TypeScript en PR hacia `develop`, pushes a esa rama, semanalmente en la rama por defecto y ejecuciones manuales. Las acciones están fijadas por SHA y los permisos se limitan al análisis. Los resultados aparecen en Security → Code scanning. Que el workflow pase significa que el análisis terminó; revisar las alertas por separado. No activar Default setup encima de esta configuración avanzada. Tras el merge y la primera ejecución de la rama por defecto, exigir los checks relevantes de CodeQL en reglas de ramas. Escaneo de dependencias y secretos son controles distintos.

[GitHub CodeQL advanced setup](https://docs.github.com/en/code-security/how-tos/find-and-fix-code-vulnerabilities/configure-code-scanning/configuring-advanced-setup-for-code-scanning)
