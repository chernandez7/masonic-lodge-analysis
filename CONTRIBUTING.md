# Contributing to Lodge Meeting Analyzer

Thanks for your interest in contributing! This project welcomes contributions from the community.

## Getting Started

### Prerequisites

- Node.js >= 22.16.0
- npm (comes with Node.js)

### Setup

1. **Fork and Clone**

   ```bash
   git clone https://github.com/YOUR_USERNAME/lodge-meeting-analyzer.git
   cd lodge-meeting-analyzer
   ```

2. **Install Dependencies**

   ```bash
   npm install
   ```

3. **Create Your Data File**
   Create a `lodges.ts` file with your jurisdiction's data (see README for structure)

4. **Run Tests**
   ```bash
   npm test              # Run all tests
   npm run test:coverage # Check coverage (must be 100%)
   npm run type-check    # Verify TypeScript types
   ```

## Development Workflow

1. **Create a Branch**

   ```bash
   git checkout -b feature/your-feature-name
   ```

2. **Make Your Changes**
   - Write clean, typed TypeScript code
   - Follow existing code style and conventions
   - Add tests for new functionality

3. **Ensure Quality**

   ```bash
   npm test              # All tests must pass
   npm run type-check    # No TypeScript errors
   npm run test:coverage # Maintain 100% coverage
   ```

4. **Commit Your Changes**

   ```bash
   git add .
   git commit -m "Brief description of changes"
   ```

5. **Push and Create PR**
   ```bash
   git push origin feature/your-feature-name
   ```
   Then open a Pull Request on GitHub with:
   - Clear description of what changed
   - Why the change is needed
   - Any breaking changes or migration notes

## Code Standards

- **TypeScript**: Use strict mode, add proper types
- **Tests**: 100% code coverage required
- **Comments**: Explain complex logic, not obvious code
- **Formatting**: Follow existing style (consider using Prettier)

## Areas for Contribution

- **Parser improvements**: Better handling of edge cases in meeting times
- **Analysis algorithms**: New conflict detection strategies
- **Visualization**: Enhanced HTML reports and charts
- **Documentation**: Tutorials, examples, or clarifications
- **Bug fixes**: Check the [issues page](https://github.com/chernandez7/lodge-meeting-analyzer/issues)

## Questions or Issues?

- Open an [issue](https://github.com/chernandez7/lodge-meeting-analyzer/issues) for bugs or feature requests
- Check existing issues before creating new ones
- Be respectful and constructive in discussions

## License

By contributing, you agree that your contributions will be licensed under the MIT License.
