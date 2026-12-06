# 1. Authentication & Project Setup
gcloud.cmd.cmd --version

gcloud.cmd auth login
gcloud.cmd auth list

## Set active GCP project 
gcloud.cmd config set project {Project_ID}

## Check current active project 
gcloud.cmd config get-value project

## 2. Enabling Required GCP APIs
# Enable Artifact Registry API
gcloud.cmd services enable artifactregistry.googleapis.com

# Enable Cloud Run API (if deploying to Cloud Run):
gcloud.cmd services enable artifactregistry.googleapis.com

# Enable Compute Engine API (if using a VM):
gcloud.cmd services enable compute.googleapis.com

# 3. Artifact Registry & Docker Integration
## Authorize Docker to push/pull from a region's Registry
gcloud.cmd auth configure-docker asia-east1-docker.pkg.dev

## Create/list/Tag/push a Docker repository
gcloud.cmd artifacts repositories create app-repo --repository-format=docker --location=asia-east1
gcloud.cmd artifacts repositories list --location=asia-east1

docker tag rebas-lab:local asia-east1-docker.pkg.dev/{Project_ID}/app-repo/rebas-lab:v1
docker push asia-east1-docker.pkg.dev/{Project_ID}/app-repo/rebas-lab:v1

# 4. Deployment Commands
## Cloud Run
gcloud.cmd run deploy rebas-lab --image=asia-east1-docker.pkg.dev/{Project_ID}/app-repo/rebas-lab:v1 --region=asia-east1 --platform=managed --allow-unauthenticated

## Compute Engine VM
gcloud.cmd compute instances create rebas-vm --zone=asia-east1-b --machine-type=e2-micro --image-family=ubuntu-2204-lts --image-project=ubuntu-os-cloud
gcloud.cmd compute ssh rebas-vm --zone=asia-east1-b