# Prompt Loader - Load prompts from external .txt files
from pathlib import Path
from typing import Dict, Optional

class PromptLoader:
    """Utility class to load agent prompts from external text files"""
    
    _cache: Dict[str, str] = {}
    _prompts_dir: Optional[Path] = None
    
    @classmethod
    def get_prompts_dir(cls) -> Path:
        """Get the prompts directory path"""
        if cls._prompts_dir is None:
            cls._prompts_dir = Path(__file__).parent / "prompts"
        return cls._prompts_dir
    
    @classmethod
    def load_prompt(cls, prompt_name: str) -> str:
        """
        Load a prompt from a .txt file
        
        Args:
            prompt_name: Name of the prompt file (without .txt extension)
            
        Returns:
            The prompt template as a string
            
        Raises:
            FileNotFoundError: If the prompt file doesn't exist
        """
        # Check cache first
        if prompt_name in cls._cache:
            return cls._cache[prompt_name]
        
        # Load from file
        prompts_dir = cls.get_prompts_dir()
        prompt_file = prompts_dir / f"{prompt_name}.txt"
        
        if not prompt_file.exists():
            raise FileNotFoundError(
                f"Prompt file not found: {prompt_file}\n"
                f"Please ensure the file exists in the prompts directory."
            )
        
        try:
            prompt_content = prompt_file.read_text(encoding='utf-8')
            cls._cache[prompt_name] = prompt_content
            return prompt_content
        except Exception as e:
            raise RuntimeError(f"Error reading prompt file {prompt_file}: {e}")
    
    @classmethod
    def clear_cache(cls):
        """Clear the prompt cache (useful for reloading prompts during development)"""
        cls._cache.clear()
    
    @classmethod
    def reload_prompt(cls, prompt_name: str) -> str:
        """Force reload a prompt from disk, bypassing cache"""
        if prompt_name in cls._cache:
            del cls._cache[prompt_name]
        return cls.load_prompt(prompt_name)
