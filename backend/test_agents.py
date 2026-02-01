# Test AI Agents
from agents import AnalystAgent, WriterAgent, AuditorAgent, InterrogatorAgent, GatekeeperAgent

def test_agents():
    """Test the AI agents with mock data"""
    # Mock API key (replace with real one for actual testing)
    api_key = "mock-api-key"
    
    # Test Analyst Agent
    print("Testing Analyst Agent...")
    analyst = AnalystAgent(api_key)
    job_posting = """
    Senior Python Developer
    
    Requirements:
    - 5+ years Python experience
    - Django or FastAPI framework
    - Cloud computing (AWS/GCP)
    - Team leadership
    """
    try:
        analysis = analyst.analyze_job_posting(job_posting)
        print("Analyst Agent test passed")
    except Exception as e:
        print(f"Analyst Agent test failed: {e}")
    
    # Test Writer Agent
    print("\nTesting Writer Agent...")
    writer = WriterAgent(api_key)
    user_docs = [
        "Python developer with 6 years experience",
        "Built APIs with FastAPI",
        "AWS certified solutions architect"
    ]
    try:
        cv_content = writer.generate_cv_content(analysis, user_docs)
        print("Writer Agent test passed")
    except Exception as e:
        print(f"Writer Agent test failed: {e}")
    
    # Test Auditor Agent
    print("\nTesting Auditor Agent...")
    auditor = AuditorAgent(api_key)
    try:
        verification = auditor.verify_content(cv_content, user_docs)
        print("Auditor Agent test passed")
    except Exception as e:
        print(f"Auditor Agent test failed: {e}")
    
    # Test Interrogator Agent
    print("\nTesting Interrogator Agent...")
    interrogator = InterrogatorAgent(api_key)
    try:
        question = interrogator.ask_user("Agile methodology experience")
        print("Interrogator Agent test passed")
    except Exception as e:
        print(f"Interrogator Agent test failed: {e}")
    
    # Test Gatekeeper Agent
    print("\nTesting Gatekeeper Agent...")
    gatekeeper = GatekeeperAgent()
    pdf_content = "Python Django AWS FastAPI"
    required_keywords = ["Python", "Django", "AWS"]
    try:
        validation = gatekeeper.validate_pdf(pdf_content, required_keywords)
        print("Gatekeeper Agent test passed")
        print(f"Validation result: {validation}")
    except Exception as e:
        print(f"Gatekeeper Agent test failed: {e}")

if __name__ == "__main__":
    test_agents()