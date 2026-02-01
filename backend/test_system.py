# System Test Script
import sys
import os

# Add the backend directory to Python path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from services import CVGenerationService
from config import settings

def test_full_system():
    """Test the complete CV generation workflow"""
    # Initialize service
    service = CVGenerationService(
        db_url=settings.DATABASE_URL,
        api_key=settings.GOOGLE_API_KEY
    )
    
    # Sample data
    user_id = "test_user_1"
    job_posting = """
    Senior Python Developer - Remote
    
    Requirements:
    - 5+ years of Python development experience
    - Experience with FastAPI or Django
    - Cloud computing (AWS, GCP, or Azure)
    - Team leadership experience
    - Bachelor's degree in Computer Science or related field
    
    Nice to have:
    - Kubernetes and Docker experience
    - Machine learning knowledge
    - Open source contributions
    """
    
    user_documents = [
        "Python Developer with 6 years of experience in web development",
        "Built multiple APIs using FastAPI and Django REST Framework",
        "AWS Certified Solutions Architect - Associate",
        "Led a team of 5 developers on a major e-commerce platform",
        "Bachelor of Science in Computer Science from MIT",
        "Contributed to several open source projects on GitHub"
    ]
    
    try:
        # Generate CV
        result = service.generate_cv(user_id, job_posting, user_documents)
        
        print("CV Generation Result:")
        print(f"Status: {result['status']}")
        
        if result['status'] == 'completed':
            print(f"CV ID: {result['cv_id']}")
            print(f"PDF Path: {result['pdf_path']}")
            print(f"Validation: {result['validation']}")
            return True
        else:
            print(f"Questions for user: {result['questions']}")
            return False
            
    except Exception as e:
        print(f"System test failed: {e}")
        import traceback
        traceback.print_exc()
        return False
    finally:
        service.close()

if __name__ == "__main__":
    test_full_system()