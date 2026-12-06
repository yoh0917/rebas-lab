# Build
docker build -f dockerfile -t rebas-lab:local .

# Run with .env 
docker run -d --name rebas-lab-container -p 3000:3000 --env-file .env rebas-lab:local

# Run with variable
docker run -d --name rebas-lab-container -p 3000:3000 -e PORT=3000 -e CONNECTIONSTRING="Server=host.docker.internal,1433;Database=rebas-lab;User Id=;Password=;Encrypt=true;TrustServerCertificate=true;" rebas-lab:local

docker run -d --name rebas-lab-container -p 3000:3000 -e PORT=3000 -e CONNECTIONSTRING="Server=;Database=rebas-lab;User Id=;Password=;Encrypt=true;TrustServerCertificate=true" rebas-lab:local


# Container Status
docker ps

# Container output log
docker logs -f rebas-lab-container

