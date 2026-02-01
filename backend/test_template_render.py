
import os
import sys
from pathlib import Path
from models import CVData, ExperienceEntry

# Add backend directory to path
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from pdf_generator import TypstPDFGenerator

def test_generation():
    print("Testing PDF Generation...")
    
    # Mock Data
    cv_data = CVData(
        summary="Experienced developer with a passion for automation.",
        experiences=[
            ExperienceEntry(
                title="Senior Developer",
                company="Tech Corp",
                date_range="2020-Present",
                description_bullets=["Built things", "Fixed things"]
            )
        ],
        skills=["Python", "AI", "Automation"],
        ats_compatibility_score=95
    )
    
    generator = TypstPDFGenerator()
    
    try:
        # Test generation
        output_path = generator.generate(cv_data, "test_cv_output")
        if output_path and output_path.exists():
            print(f"SUCCESS: PDF created at {output_path}")
        else:
            print("FAILURE: PDF not created")
            
    except Exception as e:
        print(f"EXCEPTION: {e}")
        import traceback
        traceback.print_exc()

if __name__ == "__main__":
    test_generation()
