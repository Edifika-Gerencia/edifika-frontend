// Solo desarrollo local: API Gateway corriendo en la PC (docker compose).
// Uso: ng serve --configuration local
export const environment = {
  production: false,
  apiUrl: 'http://localhost:8080/api/v1'
};
