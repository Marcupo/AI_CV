# System Test with Mock Database
import sys
import os

# Add the backend directory to Python path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from agents import AnalystAgent, WriterAgent, AuditorAgent, InterrogatorAgent, GatekeeperAgent
from pdf_generator import PDFGenerator
from models import CVData

def test_system_with_mock_db():
    """Test the system with mock database"""
    # Initialize agents
    api_key = os.getenv("GOOGLE_API_KEY", "mock-api-key")
    
    analyst = AnalystAgent(api_key)
    writer = WriterAgent(api_key)
    auditor = AuditorAgent(api_key)
    interrogator = InterrogatorAgent(api_key)
    gatekeeper = GatekeeperAgent()
    pdf_generator = PDFGenerator()
    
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
        # Step 1: Analyze job posting
        print("Step 1: Analyzing job posting...")
        job_analysis = analyst.analyze_job_posting(job_posting)
        print(f"Job analysis completed: {job_analysis.get('analysis', 'No analysis')[:100]}...")
        
        # Step 2: Generate CV content
        print("\nStep 2: Generating CV content...")
        cv_content = writer.generate_cv_content(job_analysis, user_documents)
        print(f"CV content generated: {cv_content.get('cv_content', 'No content')[:100]}...")
        
        # Step 3: Verify content
        print("\nStep 3: Verifying content...")
        verification = auditor.verify_content(cv_content, user_documents)
        print(f"Content verification: {verification.get('verification', 'No verification')[:100]}...")
        
        # Step 4: Handle missing information
        if verification.get("missing_info"):
            print("\nStep 4: Handling missing information...")
            user_questions = []
            for info in verification["missing_info"]:
                question = interrogator.ask_user(info)
                user_questions.append(question)
            
            print(f"Questions for user: {user_questions}")
            return {"status": "needs_input", "questions": user_questions}
        
        # Step 5: Generate PDF
        print("\nStep 5: Generating PDF...")
        pdf_path = f"output_{user_id}.pdf"
        
        # Create mock CV data structure for PDF generation
        mock_cv_data = {
            "summary": "Senior Python Developer with 6+ years of experience",
            "experiences": [
                {
                    "title": "Python Developer",
                    "company": "Tech Solutions Inc.",
                    "dates": "2020 - Present",
                    "description_points": [
                        "Developed RESTful APIs using FastAPI and Django",
                        "Implemented cloud solutions on AWS and GCP",
                        "Led a team of 5 developers on major projects"
                    ]
                }
            ],
            "skills": ["Python", "Django", "FastAPI", "AWS", "GCP", "Team Leadership"]
        }
        
        pdf_generator.generate_pdf(mock_cv_data, pdf_path)
        print(f"PDF generated at: {pdf_path}")
        
        # Step 6: Validate PDF
        print("\nStep 6: Validating PDF...")
        validation = gatekeeper.validate_pdf(
            open(pdf_path).read(),
            ["Python", "Django", "AWS"]  # Sample required keywords
        )
        print(f"PDF validation: {validation}")
        
        return {
            "status": "completed",
            "pdf_path": pdf_path,
            "validation": validation
        }
        
    except Exception as e:
        print(f"System test failed: {e}")
        import traceback
        traceback.print_exc()
        return {"status": "error", "error": str(e)}

if __name__ == "__main__":
    result = test_system_with_mock_db()
    print(f"\nFinal Result: {result}")